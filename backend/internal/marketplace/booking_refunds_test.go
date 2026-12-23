package marketplace

import (
	"context"
	"errors"
	"testing"
)

func TestIntegrationCancelPaidBookingBeforeWorkQueuesOneRefund(t *testing.T) {
	f, p := paymentFixture(t)
	f.store.Payments.AutomaticRefunds = true
	ctx := context.Background()
	order := onlineOrder(t, f)
	if _, err := f.store.StartOrderPayment(ctx, f.customer, order.ID); err != nil {
		t.Fatal(err)
	}
	p.session.Status, p.session.PaymentStatus, p.session.PaymentIntent = "complete", "paid", "pi_cancellation"
	wantStatus(t, racketEvent(f, "evt_cancellation_payment", "checkout.session.completed", "acct_stringer", p.session.ID), 200)
	for _, status := range []string{"accepted", "received"} {
		if _, err := f.store.UpdateStatus(ctx, f.owner, order.ID, status); err != nil {
			t.Fatal(err)
		}
	}

	cancelled, err := f.store.UpdateStatus(ctx, f.customer, order.ID, "cancelled")
	if err != nil || cancelled.Status != "cancelled" {
		t.Fatalf("cancel after drop-off and before work: %+v, %v", cancelled, err)
	}
	order, err = f.store.GetOrder(ctx, f.customer, order.ID)
	if err != nil || order.CancellationRefund != "pending" {
		t.Fatalf("expected a pending cancellation refund: %+v, %v", order, err)
	}
	p.refundErr = errors.New("ambiguous response")
	if err := f.store.processBookingRefund(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := f.store.Pool.Exec(ctx, "UPDATE booking_cancellation_refunds SET next_attempt_at=now() WHERE order_id=$1", order.ID); err != nil {
		t.Fatal(err)
	}
	p.refundErr = nil
	p.refund = RacketRefund{ID: "re_cancellation", PaymentIntent: p.session.PaymentIntent, Currency: "eur", Amount: order.TotalCents, Status: "pending"}
	if err := f.store.processBookingRefund(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := f.store.Pool.Exec(ctx, "UPDATE booking_cancellation_refunds SET next_attempt_at=now() WHERE order_id=$1", order.ID); err != nil {
		t.Fatal(err)
	}
	p.refund.Status = "succeeded"
	if err := f.store.processBookingRefund(ctx); err != nil {
		t.Fatal(err)
	}
	if err := f.store.processBookingRefund(ctx); err != nil {
		t.Fatal(err)
	}
	order, err = f.store.GetOrder(ctx, f.customer, order.ID)
	if err != nil || order.CancellationRefund != "refunded" || p.refundCalls != 2 {
		t.Fatalf("expected a confirmed refund after one retry and read-only polling: state=%s refund calls=%d err=%v",
			order.CancellationRefund, p.refundCalls, err)
	}
}

func TestIntegrationRejectCancellationAfterWorkStarts(t *testing.T) {
	f, p := paymentFixture(t)
	f.store.Payments.AutomaticRefunds = true
	ctx := context.Background()
	order := onlineOrder(t, f)
	if _, err := f.store.StartOrderPayment(ctx, f.customer, order.ID); err != nil {
		t.Fatal(err)
	}
	p.session.Status, p.session.PaymentStatus, p.session.PaymentIntent = "complete", "paid", "pi_started"
	wantStatus(t, racketEvent(f, "evt_started_payment", "checkout.session.completed", "acct_stringer", p.session.ID), 200)
	for _, status := range []string{"accepted", "received", "in_progress", "ready", "completed"} {
		if _, err := f.store.UpdateStatus(ctx, f.owner, order.ID, status); err != nil {
			t.Fatal(err)
		}
		if status != "accepted" && status != "received" {
			_, err := f.store.UpdateStatus(ctx, f.customer, order.ID, "cancelled")
			wantProblem(t, err, "invalid_transition")
		}
	}
	if err := f.store.processBookingRefund(ctx); err != nil || p.refundCalls != 0 {
		t.Fatalf("work that was already started should not create a refund, calls=%d err=%v", p.refundCalls, err)
	}
}
