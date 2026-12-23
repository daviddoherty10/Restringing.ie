package marketplace

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5"
)

func (s *Store) canCancelBeforeWork(o Order) bool {
	return s.Payments != nil && s.Payments.AutomaticRefunds && o.PaymentMethod == "online" &&
		oneOf(o.Status, "placed", "accepted", "received")
}

func (s *Store) queueBookingRefund(ctx context.Context, tx pgx.Tx, o Order) error {
	if o.PaymentReviewRequired {
		return problem(409, "payment_under_review", "Contact support to review this payment before cancelling.")
	}
	if !oneOf(o.PaymentStatus, "paid", "partially_refunded") || o.TotalCents == 0 {
		return nil
	}
	queued, err := tx.Exec(ctx, `INSERT INTO booking_cancellation_refunds(order_id,account_id,payment_intent,live)
        SELECT order_id,account_id,payment_intent,$2 FROM order_checkout_attempts
        WHERE order_id=$1 AND NOT resolved AND payment_intent IS NOT NULL`, o.ID, s.Payments.Live)
	if err == nil && queued.RowsAffected() != 1 {
		return problem(409, "refund_requires_review", "Contact support to confirm the original payment before cancelling.")
	}
	return err
}

func (s *Store) RunBookingRefunds(ctx context.Context) {
	ticker := time.NewTicker(3 * time.Second)
	defer ticker.Stop()
	for {
		if err := s.processBookingRefund(ctx); err != nil && ctx.Err() == nil {
			slog.Error("Could not reconcile a booking cancellation refund", "error", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (s *Store) processBookingRefund(ctx context.Context) error {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	var id, account, intent, providerID, status string
	var total int
	var safeToRetry, dispute bool
	err = tx.QueryRow(ctx, `SELECT r.order_id::text,r.account_id,r.payment_intent,COALESCE(r.refund_id,''),
            o.payment_status,o.total_cents,r.requested_at > now()-interval '20 hours',o.payment_review_required
        FROM booking_cancellation_refunds r JOIN orders o ON o.id=r.order_id
        WHERE r.state='pending' AND r.live=$1 AND r.next_attempt_at<=now()
        ORDER BY r.next_attempt_at,r.order_id LIMIT 1 FOR UPDATE OF r,o SKIP LOCKED`, s.Payments.Live).Scan(
		&id, &account, &intent, &providerID, &status, &total, &safeToRetry, &dispute)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	next := "pending"
	switch {
	case status == "refunded" && providerID == "":
		next = "refunded"
	case providerID == "" && (!safeToRetry || dispute):
		// Stripe can prune idempotency keys after 24 hours. An ambiguous older
		// request or open dispute must be reconciled in the Dashboard.
		next = "review"
	default:
		var refund RacketRefund
		if providerID == "" {
			refund, err = s.Payments.Provider.CreateCancellationRefund(ctx, account, intent, id)
		} else {
			refund, err = s.Payments.Provider.Refund(ctx, account, providerID)
		}
		if err == nil && refund.ID != "" && (providerID == "" || refund.ID == providerID) &&
			refund.PaymentIntent == intent && refund.Currency == "eur" && refund.Amount > 0 && refund.Amount <= total {
			providerID = refund.ID
			switch refund.Status {
			case "succeeded":
				next = "refunded"
			case "pending":
			default:
				next = "review"
			}
		}
	}
	if _, err := tx.Exec(ctx, `UPDATE booking_cancellation_refunds SET state=$2,refund_id=NULLIF($3,''),
        next_attempt_at=now()+interval '1 minute' WHERE order_id=$1`, id, next, providerID); err != nil {
		return err
	}
	if next == "refunded" && status != "refunded" {
		if _, err := tx.Exec(ctx, `UPDATE orders SET payment_status='refunded',updated_at=clock_timestamp() WHERE id=$1`, id); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `INSERT INTO order_payment_events(order_id,from_status,to_status,reason)
			VALUES($1,$2,'refunded','Cancellation refund confirmed by Stripe')`, id, status); err != nil {
			return err
		}
	}
	if next == "review" {
		slog.Warn("Booking cancellation refund needs support review", "order_id", id)
	}
	return tx.Commit(ctx)
}
