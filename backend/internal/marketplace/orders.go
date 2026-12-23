package marketplace

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

	"github.com/jackc/pgx/v5"
)

func (s *Store) CreateOrder(ctx context.Context, a Actor, quoteID, key string, legal ...*BookingAcceptance) (Order, bool, error) {
	var acceptance *BookingAcceptance
	if len(legal) > 0 {
		acceptance = legal[0]
	}
	return s.createOrder(ctx, a, quoteID, key, acceptance, "")
}

func (s *Store) createOrder(ctx context.Context, a Actor, quoteID, key string, acceptance *BookingAcceptance, slotID string) (Order, bool, error) {
	slotID = strings.ToLower(slotID)
	quoteID = strings.ToLower(quoteID)
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return Order{}, false, err
	}
	defer tx.Rollback(ctx)
	// Serialize booking creation with reviewed account closure, including requests
	// authenticated just before the account's sessions were revoked.
	var active bool
	var firstName string
	if err = tx.QueryRow(ctx, `SELECT status='active',COALESCE(first_name,'') FROM users WHERE id=$1 FOR SHARE`, a.ID).Scan(&active, &firstName); err != nil {
		return Order{}, false, missing(err)
	}
	if !active {
		return Order{}, false, problem(403, "account_closed", "An active account is required to place an order.")
	}

	// Serialize retries even before an order row exists. Unique constraints are
	// the final defence; the payload must also match the original request.
	if _, err = tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1,0))`, a.ID+":"+key); err != nil {
		return Order{}, false, err
	}
	existing, err := jsonOrder(tx.QueryRow(ctx, `SELECT `+orderCols+` FROM orders WHERE customer_id=$1 AND idempotency_key=$2`, a.ID, key))
	if err == nil {
		if existing.QuoteID != quoteID {
			return Order{}, false, problem(409, "idempotency_conflict", "This key was already used with a different quote.")
		}
		if e := legalRetry(ctx, tx, existing.ID, acceptance); e != nil {
			return Order{}, false, e
		}
		var originalSlot string
		if err := tx.QueryRow(ctx, `SELECT COALESCE((SELECT slot_id::text FROM order_handovers WHERE order_id=$1 AND stage='drop_off'),'')`, existing.ID).Scan(&originalSlot); err != nil {
			return Order{}, false, err
		}
		if originalSlot != slotID {
			return Order{}, false, problem(409, "idempotency_conflict", "This key was already used with a different drop-off appointment.")
		}
		return existing, true, tx.Commit(ctx)
	}
	var p *Problem
	if !errors.As(err, &p) || p.Status != 404 {
		return Order{}, false, err
	}
	if strings.TrimSpace(firstName) == "" {
		return Order{}, false, problem(403, "profile_name_required", "Add your name before placing a booking.")
	}
	var q Quote
	var legalVersion string
	var raw []byte
	err = tx.QueryRow(ctx, `SELECT id::text,stringer_id::text,configuration,fingerprint,expires_at,COALESCE(legal_version_id::text,'') FROM quotes WHERE id=$1 AND customer_id=$2 FOR UPDATE`, quoteID, a.ID).Scan(&q.ID, &q.StringerID, &raw, &q.Fingerprint, &q.ExpiresAt, &legalVersion)
	if err != nil {
		return Order{}, false, missing(err)
	}
	if expired(q.ExpiresAt) {
		return Order{}, false, problem(409, "quote_expired", "Request a fresh quote before ordering.")
	}
	if err = json.Unmarshal(raw, &q.Configuration); err != nil {
		return Order{}, false, err
	}
	shop, err := lockStringer(ctx, tx, q.StringerID)
	if err != nil {
		return Order{}, false, err
	}
	if err = s.requireTrader(ctx, tx, q.StringerID); err != nil {
		return Order{}, false, err
	}
	if err = requireOpen(shop); err != nil {
		return Order{}, false, err
	}
	if err = requireBookingCapacity(ctx, tx, q.StringerID); err != nil {
		return Order{}, false, err
	}
	fresh, r, v, c, err := s.calculate(ctx, tx, q.StringerID, q.Configuration.Booking)
	if err != nil {
		return Order{}, false, err
	}
	if fresh.Fingerprint != q.Fingerprint {
		return Order{}, false, problem(409, "quote_changed", "Prices, catalogue details or service rules changed. Request a new quote.")
	}
	cfg, _ := json.Marshal(fresh.Configuration)
	lines, _ := json.Marshal(fresh.Breakdown)
	o, err := jsonOrder(tx.QueryRow(ctx, `INSERT INTO orders(customer_id,stringer_id,quote_id,idempotency_key,configuration,breakdown,total_cents,currency,payment_method) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING `+orderCols, a.ID, q.StringerID, q.ID, key, cfg, lines, fresh.TotalCents, fresh.Currency, orderPaymentMethod(fresh.Configuration.Booking)))
	if err != nil {
		return Order{}, false, err
	}
	if err = recordDropOff(ctx, tx, o, slotID); err != nil {
		return Order{}, false, err
	}
	if err = s.recordConfirmation(ctx, tx, a, o, legalVersion, acceptance); err != nil {
		return Order{}, false, err
	}
	if err = reserveOrderItems(ctx, tx, a, o, r, v, c); err != nil {
		return Order{}, false, err
	}

	if _, err = tx.Exec(ctx, `INSERT INTO order_status_events(order_id,actor_id,to_status) VALUES($1,$2,'placed')`, o.ID, a.ID); err != nil {
		return Order{}, false, err
	}
	if o.PaymentMethod != "online" {
		if err = notifyNewOrder(ctx, tx, o); err != nil {
			return Order{}, false, err
		}
	}
	return o, false, tx.Commit(ctx)
}

func canReadOrder(ctx context.Context, db DB, a Actor, o Order) error {
	if a.ID == o.CustomerID || a.Admin {
		return nil
	}
	if err := authorize(ctx, db, a, o.StringerID, false); err != nil {
		var p *Problem
		if errors.As(err, &p) && p.Status == 403 {
			return problem(404, "not_found", "The requested order was not found.")
		}
		return err
	}
	return nil
}
func (s *Store) GetOrder(ctx context.Context, a Actor, id string) (Order, error) {
	o, err := jsonOrder(s.Pool.QueryRow(ctx, `SELECT `+orderCols+` FROM orders WHERE id=$1`, id))
	if err != nil {
		return o, err
	}
	if err = canReadOrder(ctx, s.Pool, a, o); err != nil {
		return Order{}, err
	}
	o.CanCancelBeforeWork = s.canCancelBeforeWork(o) && !o.PaymentReviewRequired
	if o.Status == "cancelled" && o.PaymentMethod == "online" {
		err = s.Pool.QueryRow(ctx, `SELECT state FROM booking_cancellation_refunds WHERE order_id=$1`, id).Scan(&o.CancellationRefund)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return Order{}, err
		}
		if o.CancellationRefund == "review" && o.PaymentStatus == "refunded" {
			o.CancellationRefund = "refunded"
		}
	}
	rows, err := s.Pool.Query(ctx, `SELECT from_status,to_status,created_at FROM order_status_events WHERE order_id=$1 ORDER BY created_at,id`, id)
	if err != nil {
		return o, err
	}
	defer rows.Close()
	o.Events = []OrderEvent{}
	for rows.Next() {
		var e OrderEvent
		if err = rows.Scan(&e.From, &e.To, &e.CreatedAt); err != nil {
			return o, err
		}
		o.Events = append(o.Events, e)
	}
	if err = rows.Err(); err != nil {
		return o, err
	}
	rows.Close()
	payments, err := s.Pool.Query(ctx, `SELECT from_status,to_status,reason,created_at FROM order_payment_events WHERE order_id=$1 ORDER BY created_at,id`, id)
	if err != nil {
		return o, err
	}
	defer payments.Close()
	o.PaymentEvents = []PaymentEvent{}
	for payments.Next() {
		var e PaymentEvent
		if err = payments.Scan(&e.From, &e.To, &e.Reason, &e.CreatedAt); err != nil {
			return o, err
		}
		o.PaymentEvents = append(o.PaymentEvents, e)
	}
	return o, payments.Err()
}
func (s *Store) ListOrders(ctx context.Context, a Actor, stringerID, status string, f Filters) (Page[Order], error) {
	out := Page[Order]{Data: []Order{}, Page: f.Page, PageSize: f.PageSize}
	if stringerID != "" {
		if err := authorize(ctx, s.Pool, a, stringerID, false); err != nil {
			return out, err
		}
	}
	base := ` FROM orders WHERE (($1='' AND customer_id=$2) OR stringer_id=NULLIF($1,'')::uuid) AND ($3='' OR status=$3)`
	if err := s.Pool.QueryRow(ctx, `SELECT count(*)`+base, stringerID, a.ID, status).Scan(&out.Total); err != nil {
		return out, err
	}
	rows, err := s.Pool.Query(ctx, `SELECT `+orderCols+base+` ORDER BY created_at DESC,id LIMIT $4 OFFSET $5`, stringerID, a.ID, status, f.PageSize, (f.Page-1)*f.PageSize)
	if err != nil {
		return out, err
	}
	defer rows.Close()
	for rows.Next() {
		o, e := jsonOrder(rows)
		if e != nil {
			return out, e
		}
		out.Data = append(out.Data, o)
	}
	return out, rows.Err()
}

// SavedRackets returns the latest placed setup for each customer-entered racket label.
func (s *Store) SavedRackets(ctx context.Context, a Actor) ([]SavedRacket, error) {
	rows, err := s.Pool.Query(ctx, `
		SELECT id::text, configuration FROM (
			SELECT DISTINCT ON (configuration->>'sport', lower(configuration->>'racket_details'))
				id, configuration, created_at
			FROM orders
			WHERE customer_id=$1 AND status <> 'cancelled'
				AND configuration->>'sport' IN ('tennis','badminton','squash')
				AND configuration->>'racket_details' <> ''
			ORDER BY configuration->>'sport', lower(configuration->>'racket_details'), created_at DESC, id
		) AS rackets ORDER BY created_at DESC, id`, a.ID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []SavedRacket{}
	for rows.Next() {
		var saved SavedRacket
		if err := rows.Scan(&saved.OrderID, &saved.Configuration); err != nil {
			return nil, err
		}
		out = append(out, saved)
	}
	return out, rows.Err()
}

func (s *Store) UpdateStatus(ctx context.Context, a Actor, id, status string) (Order, error) {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return Order{}, err
	}
	defer tx.Rollback(ctx)
	var stringerID string
	if err = tx.QueryRow(ctx, `SELECT stringer_id::text FROM orders WHERE id=$1`, id).Scan(&stringerID); err != nil {
		return Order{}, missing(err)
	}
	// Every business mutation takes this lock first, including stock adjustments.
	if _, err = lockStringer(ctx, tx, stringerID); err != nil {
		return Order{}, err
	}
	o, err := jsonOrder(tx.QueryRow(ctx, `SELECT `+orderCols+` FROM orders WHERE id=$1 FOR UPDATE`, id))
	if err != nil {
		return o, err
	}
	manager := a.Admin
	if !manager {
		err = authorize(ctx, tx, a, stringerID, false)
		if err == nil {
			manager = true
		} else {
			var p *Problem
			if !errors.As(err, &p) || p.Status != 403 {
				return Order{}, err
			}
		}
	}
	if !manager && a.ID != o.CustomerID {
		return Order{}, problem(404, "not_found", "The requested order was not found.")
	}
	if !CanTransition(o.Status, status, manager) && !(status == "cancelled" && s.canCancelBeforeWork(o)) {
		return Order{}, problem(409, "invalid_transition", "This status transition is not permitted.")
	}
	if status == "cancelled" && o.PaymentMethod == "online" {
		if err = s.cancelOnlineCheckout(ctx, tx, o); err != nil {
			return Order{}, err
		}
	}
	if status == "cancelled" && s.canCancelBeforeWork(o) {
		if err = s.queueBookingRefund(ctx, tx, o); err != nil {
			return Order{}, err
		}
	}
	if (status == "accepted" || status == "in_progress") && o.PaymentMethod == "online" && (o.PaymentStatus != "paid" || o.PaymentReviewRequired) {
		return Order{}, problem(409, "online_payment_required", "Stripe must confirm payment and clear any payment review before work can go ahead.")
	}
	if status == "accepted" {
		now, err := databaseTime(ctx, tx)
		if err != nil {
			return Order{}, err
		}
		usage, err := businessUsage(ctx, tx, stringerID, now)
		if err != nil {
			return Order{}, err
		}
		if !usage.CanAccept {
			return Order{}, problem(409, "booking_limit_reached", "The free plan includes five accepted bookings per Irish calendar month. Upgrade or wait until the next month to accept another booking.")
		}
		if _, err = tx.Exec(ctx, `INSERT INTO booking_usage(order_id,stringer_id,accepted_at) VALUES($1,$2,$3)`, id, stringerID, now); err != nil {
			return Order{}, err
		}
	}
	if status == "in_progress" {
		if e := s.legalStartAllowed(ctx, tx, id); e != nil {
			return Order{}, e
		}
	}
	o, err = recordOrderStatus(ctx, tx, o, a.ID, status)
	if err != nil {
		return o, err
	}
	if err = notifyOrder(ctx, tx, o, a.ID, "status:"+o.ID+":"+status, "status", statusNotification(status)); err != nil {
		return Order{}, err
	}
	return o, tx.Commit(ctx)
}

func recordOrderStatus(ctx context.Context, tx pgx.Tx, o Order, actorID, status string) (Order, error) {
	if status == "in_progress" || status == "cancelled" {
		if err := transitionReservations(ctx, tx, actorID, o.ID, status); err != nil {
			return Order{}, err
		}
	}
	if _, err := tx.Exec(ctx, `INSERT INTO order_status_events(order_id,actor_id,from_status,to_status) VALUES($1,$2,$3,$4)`, o.ID, nullUUID(actorID), o.Status, status); err != nil {
		return Order{}, err
	}
	return jsonOrder(tx.QueryRow(ctx, `UPDATE orders SET status=$2,updated_at=now() WHERE id=$1 RETURNING `+orderCols, o.ID, status))
}

func (s *Store) IncomingOrder(ctx context.Context, a Actor, stringerID, orderID string) (IncomingOrder, error) {
	var out IncomingOrder
	if err := authorize(ctx, s.Pool, a, stringerID, false); err != nil {
		return out, err
	}
	order, err := s.GetOrder(ctx, a, orderID)
	if err != nil {
		return out, err
	}
	if order.StringerID != stringerID {
		return out, problem(404, "not_found", "The requested order was not found.")
	}
	out.Order = order
	err = s.Pool.QueryRow(ctx, `SELECT phone_number,COALESCE(first_name,''),COALESCE(last_name,'') FROM users WHERE id=$1`, order.CustomerID).Scan(&out.Customer.Phone, &out.Customer.FirstName, &out.Customer.LastName)
	return out, missing(err)
}

func statusNotification(status string) string {
	switch status {
	case "accepted":
		return "Your booking is confirmed"
	case "received":
		return "Your racket has been received"
	case "in_progress":
		return "Your racket is being restrung"
	case "ready":
		return "Your racket is ready for collection"
	case "completed":
		return "Your order is complete"
	case "cancelled":
		return "Order cancelled"
	default:
		return "Order updated"
	}
}

func orderPaymentMethod(b Booking) string {
	if b.PaymentMethod == "" {
		return "cash"
	}
	return b.PaymentMethod
}
