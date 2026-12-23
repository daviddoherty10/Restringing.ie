package marketplace

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

type fakeRacketPayments struct {
	staleChargeOnce *RacketCharge
	mu              sync.Mutex
	account         PaymentAccount
	session         RacketCheckout
	charge          RacketCharge
	disputeStatus   string
	refund          RacketRefund
	refundCalls     int
	refundErr       error
	keys            []string
	fail            bool
}

func newPaymentProvider() *fakeRacketPayments {
	p := &fakeRacketPayments{disputeStatus: "needs_response"}
	p.account.ID = "acct_stringer"
	p.account.Configuration.Merchant.Capabilities.CardPayments.Status = "active"
	return p
}
func (p *fakeRacketPayments) CreateAccount(context.Context, string, string) (PaymentAccount, error) {
	return p.account, nil
}
func (p *fakeRacketPayments) Account(context.Context, string) (PaymentAccount, error) {
	return p.account, nil
}
func (p *fakeRacketPayments) Onboard(context.Context, string, string) (string, error) {
	return "https://accounts.stripe.com/setup/test", nil
}
func (p *fakeRacketPayments) CreateCheckout(_ context.Context, _ string, o Order, key, _ string, _ time.Time) (RacketCheckout, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.keys = append(p.keys, key)
	p.session = RacketCheckout{ID: "cs_racket", URL: "https://checkout.stripe.com/c/pay/racket", Currency: "eur", Total: o.TotalCents, Status: "open", PaymentStatus: "unpaid", Metadata: map[string]string{"order_id": o.ID}}
	if p.fail {
		p.fail = false
		return RacketCheckout{}, errors.New("ambiguous network failure")
	}
	return p.session, nil
}
func (p *fakeRacketPayments) Checkout(context.Context, string, string) (RacketCheckout, error) {
	return p.session, nil
}
func (p *fakeRacketPayments) CheckoutForIntent(context.Context, string, string) (RacketCheckout, error) {
	return p.session, nil
}
func (p *fakeRacketPayments) Expire(context.Context, string, string) (RacketCheckout, error) {
	p.session.Status = "expired"
	return p.session, nil
}
func (p *fakeRacketPayments) Charge(context.Context, string, string) (RacketCharge, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.staleChargeOnce != nil {
		c := *p.staleChargeOnce
		p.staleChargeOnce = nil
		return c, nil
	}
	return p.charge, nil
}
func (p *fakeRacketPayments) Dispute(context.Context, string, string) (RacketDispute, error) {
	return RacketDispute{Charge: "ch_racket", Status: p.disputeStatus}, nil
}
func (p *fakeRacketPayments) CreateCancellationRefund(_ context.Context, _, _, _ string) (RacketRefund, error) {
	p.refundCalls++
	return p.refund, p.refundErr
}
func (p *fakeRacketPayments) Refund(context.Context, string, string) (RacketRefund, error) {
	return p.refund, p.refundErr
}
func paymentFixture(t *testing.T) (*fixture, *fakeRacketPayments) {
	f := newFixture(t)
	p := newPaymentProvider()
	f.store.Payments = &RacketPayments{Provider: p, FrontendOrigin: "https://app.test", WebhookSecret: "whsec_test"}
	if _, e := f.store.Pool.Exec(context.Background(), `INSERT INTO stringer_payment_settings(stringer_id,account_id,account_live,account_ready,online_enabled) VALUES($1,'acct_stringer',false,true,true)`, f.shop.ID); e != nil {
		t.Fatal(e)
	}
	return f, p
}
func onlineOrder(t *testing.T, f *fixture) Order {
	t.Helper()
	b := f.booking
	b.PaymentMethod = "online"
	q, e := f.store.CreateQuote(context.Background(), f.customer, f.shop.ID, b)
	if e != nil {
		t.Fatal(e)
	}
	o, _, e := f.store.CreateOrder(context.Background(), f.customer, q.ID, "racket-payment-order-key-001")
	if e != nil {
		t.Fatal(e)
	}
	return o
}
func wantOnlineBookingNotifications(t *testing.T, f *fixture, orderID string, want int) {
	t.Helper()
	var workshop, customer int
	err := f.store.Pool.QueryRow(context.Background(), `SELECT
		count(*) FILTER (WHERE kind='new_order'),
		count(*) FILTER (WHERE user_id=$2 AND kind='status' AND title='Your booking confirmation is ready')
	FROM notifications WHERE order_id=$1`, orderID, f.customer.ID).Scan(&workshop, &customer)
	if err != nil || workshop != want || customer != want {
		t.Fatalf("booking confirmations: workshop %d, customer %d, want %d each (error %v)", workshop, customer, want, err)
	}
}
func racketEvent(f *fixture, eventID, kind, account, object string) *httptest.ResponseRecorder {
	raw := fmt.Sprintf(`{"id":"%s","type":"%s","account":"%s","livemode":false,"data":{"object":{"id":"%s"}}}`, eventID, kind, account, object)
	req := httptest.NewRequest("POST", "http://api.test/api/v1/payments/stripe/webhook", strings.NewReader(raw))
	req.Header.Set("Stripe-Signature", signature([]byte(raw), time.Now()))
	res := httptest.NewRecorder()
	Router(f.store, "http://localhost:5173").ServeHTTP(res, req)
	return res
}
func TestIntegrationOnlineOnlyBookingCutover(t *testing.T) {
	f, _ := paymentFixture(t)
	ctx := context.Background()
	if _, err := f.store.AddLot(ctx, f.owner, f.shop.ID, f.variant.ID, "set", 1, 12000); err != nil {
		t.Fatal(err)
	}
	onsite := f.booking
	onsite.PaymentMethod = "onsite"
	quote, err := f.store.CreateQuote(ctx, f.customer, f.shop.ID, onsite)
	if err != nil {
		t.Fatal(err)
	}
	const originalKey = "before-online-cutover-key"
	order, _, err := f.store.CreateOrder(ctx, f.customer, quote.ID, originalKey)
	if err != nil {
		t.Fatal(err)
	}
	stale, err := f.store.CreateQuote(ctx, f.customer, f.shop.ID, onsite)
	if err != nil {
		t.Fatal(err)
	}

	f.store.RequireOnlinePayment = true
	options, err := f.store.bookingPaymentOptions(ctx, f.store.Pool, f.shop.ID)
	if err != nil || !options.OnlineRequired || !options.OnlineAvailable || options.OnsiteCash || options.OnsiteCard {
		t.Fatalf("unexpected booking options: %+v, %v", options, err)
	}
	saved, err := f.store.PaymentSettings(ctx, f.owner, f.shop.ID)
	if err != nil || !saved.OnsiteCash || !saved.OnlineRequired {
		t.Fatalf("unexpected owner settings: %+v, %v", saved, err)
	}
	for _, method := range []string{"", "cash", "onsite"} {
		onsite.PaymentMethod = method
		_, err = f.store.CreateQuote(ctx, f.customer, f.shop.ID, onsite)
		wantProblem(t, err, "online_payment_required")
	}
	_, _, err = f.store.CreateOrder(ctx, f.customer, stale.ID, "after-online-cutover-key")
	wantProblem(t, err, "online_payment_required")
	retry, _, err := f.store.CreateOrder(ctx, f.customer, quote.ID, originalKey)
	if err != nil || retry.ID != order.ID {
		t.Fatalf("onsite retry = %s, %v", retry.ID, err)
	}
	if _, err = f.store.UpdateStatus(ctx, f.owner, order.ID, "accepted"); err != nil {
		t.Fatal(err)
	}
	if _, err = f.store.ConfirmOnsite(ctx, f.owner, order.ID, "cash"); err != nil {
		t.Fatal(err)
	}
	onlineOrder(t, f)
	shop, err := f.store.GetStringer(ctx, f.shop.ID)
	if err != nil || !shop.BookingAvailable {
		t.Fatalf("ready listing should be bookable: %+v, %v", shop, err)
	}

	if _, err = f.store.Pool.Exec(ctx, `UPDATE stringer_payment_settings SET account_ready=false WHERE stringer_id=$1`, f.shop.ID); err != nil {
		t.Fatal(err)
	}
	shop, err = f.store.GetStringer(ctx, f.shop.ID)
	if err != nil || shop.BookingAvailable {
		t.Fatalf("unready profile should be visible with booking closed: %+v, %v", shop, err)
	}
	listings, err := f.store.ListStringers(ctx, Filters{Query: f.shop.Name, Page: 1, PageSize: 20})
	if err != nil || len(listings.Data) != 1 || listings.Data[0].ID != f.shop.ID || listings.Data[0].BookingAvailable {
		t.Fatalf("unready listing should be visible with booking closed: %+v, %v", listings, err)
	}
	onsite.PaymentMethod = "online"
	_, err = f.store.CreateQuote(ctx, f.customer, f.shop.ID, onsite)
	wantProblem(t, err, "payment_method_unavailable")
}

func TestIntegrationBookingPausePreservesExistingOnlineOrders(t *testing.T) {
	f, p := paymentFixture(t)
	ctx := context.Background()
	f.store.RequireOnlinePayment = true
	booking := f.booking
	booking.PaymentMethod = "online"
	if _, err := f.store.AddLot(ctx, f.owner, f.shop.ID, f.variant.ID, "set", 1, 12000); err != nil {
		t.Fatal(err)
	}
	quote, err := f.store.CreateQuote(ctx, f.customer, f.shop.ID, booking)
	if err != nil {
		t.Fatal(err)
	}
	const key = "booking-pause-existing-order"
	order, _, err := f.store.CreateOrder(ctx, f.customer, quote.ID, key)
	if err != nil {
		t.Fatal(err)
	}
	stale, err := f.store.CreateQuote(ctx, f.other, f.shop.ID, booking)
	if err != nil {
		t.Fatal(err)
	}

	profile := ProfileInput{Name: f.shop.Name, AcceptingOrders: false}
	if _, err = f.store.UpdateProfile(ctx, f.owner, f.shop.ID, profile); err != nil {
		t.Fatal(err)
	}
	shop, err := f.store.GetStringer(ctx, f.shop.ID)
	if err != nil || shop.BookingAvailable {
		t.Fatalf("paused listing should remain visible with bookings closed: %+v, %v", shop, err)
	}
	_, err = f.store.CreateQuote(ctx, f.other, f.shop.ID, booking)
	wantProblem(t, err, "stringer_unavailable")
	_, _, err = f.store.CreateOrder(ctx, f.other, stale.ID, "booking-pause-stale-quote")
	wantProblem(t, err, "stringer_unavailable")
	retried, reused, err := f.store.CreateOrder(ctx, f.customer, quote.ID, key)
	if err != nil || !reused || retried.ID != order.ID {
		t.Fatalf("expected to recover the existing order: %+v, %v", retried, err)
	}

	if _, err = f.store.StartOrderPayment(ctx, f.customer, order.ID); err != nil {
		t.Fatal(err)
	}
	p.session.Status = "complete"
	p.session.PaymentStatus = "paid"
	p.session.PaymentIntent = "pi_racket"
	wantStatus(t, racketEvent(f, "evt_paid_while_paused", "checkout.session.completed", "acct_stringer", "cs_racket"), 200)
	if _, err = f.store.UpdateStatus(ctx, f.owner, order.ID, "accepted"); err != nil {
		t.Fatal(err)
	}
	tracked, err := f.store.GetOrder(ctx, f.customer, order.ID)
	if err != nil || tracked.Status != "accepted" || tracked.PaymentStatus != "paid" {
		t.Fatalf("customer cannot track the paid existing booking: %+v, %v", tracked, err)
	}

	profile.AcceptingOrders = true
	if _, err = f.store.UpdateProfile(ctx, f.owner, f.shop.ID, profile); err != nil {
		t.Fatal(err)
	}
	if _, err = f.store.CreateQuote(ctx, f.other, f.shop.ID, booking); err != nil {
		t.Fatal(err)
	}
}

func TestIntegrationPaymentSettingsPermissionsAndOnsiteReceipt(t *testing.T) {
	f, p := paymentFixture(t)
	_ = p
	ctx := context.Background()
	_, e := f.store.SavePaymentSettings(ctx, f.customer, f.shop.ID, PaymentSettingsInput{OnsiteCard: true})
	wantProblem(t, e, "forbidden")
	if _, e = f.store.SavePaymentSettings(ctx, f.owner, f.shop.ID, PaymentSettingsInput{OnsiteCard: true}); e != nil {
		t.Fatal(e)
	}
	legacy := f.booking
	if _, e = f.store.CreateQuote(ctx, f.customer, f.shop.ID, legacy); e == nil {
		t.Fatal("cash accepted by a card-only stringer")
	}
	b := f.booking
	b.PaymentMethod = "onsite"
	q, e := f.store.CreateQuote(ctx, f.customer, f.shop.ID, b)
	if e != nil {
		t.Fatal(e)
	}
	if !q.Configuration.OnsiteCard || q.Configuration.OnsiteCash {
		t.Fatal("wrong tender snapshot")
	}
	o, _, e := f.store.CreateOrder(ctx, f.customer, q.ID, "onsite-payment-order-key-001")
	if e != nil {
		t.Fatal(e)
	}
	if _, e = f.store.ConfirmOnsite(ctx, f.owner, o.ID, "card"); e == nil {
		t.Fatal("receipt before acceptance")
	}
	if _, e = f.store.UpdateStatus(ctx, f.owner, o.ID, "accepted"); e != nil {
		t.Fatal(e)
	}
	if _, e = f.store.ConfirmOnsite(ctx, f.customer, o.ID, "card"); e == nil {
		t.Fatal("customer marked self paid")
	}
	if _, e = f.store.ConfirmOnsite(ctx, f.owner, o.ID, "cash"); e == nil {
		t.Fatal("unsupported tender accepted")
	}
	for i := 0; i < 2; i++ {
		if _, e = f.store.ConfirmOnsite(ctx, f.owner, o.ID, "card"); e != nil {
			t.Fatal(e)
		}
	}
	saved, e := f.store.GetOrder(ctx, f.customer, o.ID)
	if e != nil || saved.PaymentMethod != "onsite" || saved.PaymentStatus != "paid" || saved.Status != "accepted" || len(saved.PaymentEvents) != 1 {
		t.Fatal("receipt not idempotent or changed fulfilment", saved, e)
	}
	if _, e = f.store.SavePaymentSettings(ctx, f.owner, f.shop.ID, PaymentSettingsInput{}); e == nil {
		t.Fatal("all payment options disabled")
	}
}
func TestIntegrationOnlineCheckoutRetryWebhooksRefundsAndDisputes(t *testing.T) {
	f, p := paymentFixture(t)
	ctx := context.Background()
	o := onlineOrder(t, f)
	wantOnlineBookingNotifications(t, f, o.ID, 0)
	confirmationPath := "/orders/" + o.ID + "/confirmation"
	wantStatus(t, f.request(t, http.MethodGet, confirmationPath, nil, f.customer, nil), http.StatusConflict)
	wantStatus(t, f.request(t, http.MethodGet, confirmationPath, nil, f.other, nil), http.StatusNotFound)
	var originalSnapshot json.RawMessage
	if e := f.store.Pool.QueryRow(ctx, `SELECT snapshot FROM booking_confirmations WHERE order_id=$1`, o.ID).Scan(&originalSnapshot); e != nil {
		t.Fatal(e)
	}
	if _, e := f.store.StartOrderPayment(ctx, f.other, o.ID); e == nil {
		t.Fatal("foreign checkout")
	}
	if _, e := f.store.ConfirmCash(ctx, f.owner, o.ID); e == nil {
		t.Fatal("online payment marked manually")
	}
	p.fail = true
	if _, e := f.store.StartOrderPayment(ctx, f.customer, o.ID); e == nil {
		t.Fatal("ambiguous failure lost")
	}
	if _, e := f.store.StartOrderPayment(ctx, f.customer, o.ID); e != nil {
		t.Fatal(e)
	}
	if len(p.keys) != 2 || p.keys[0] != p.keys[1] {
		t.Fatal("checkout retry changed idempotency key", p.keys)
	}
	saved, e := f.store.GetOrder(ctx, f.customer, o.ID)
	if e != nil || saved.PaymentStatus != "unpaid" {
		t.Fatal("browser created paid status")
	}
	_, e = f.store.UpdateStatus(ctx, f.owner, o.ID, "accepted")
	wantProblem(t, e, "online_payment_required")
	p.session.Status = "complete"
	p.session.PaymentIntent = "pi_racket"
	wantStatus(t, racketEvent(f, "evt_unpaid", "checkout.session.completed", "acct_stringer", "cs_racket"), 200)
	saved, _ = f.store.GetOrder(ctx, f.customer, o.ID)
	if saved.PaymentStatus != "unpaid" {
		t.Fatal("async unpaid session marked paid")
	}
	wantOnlineBookingNotifications(t, f, o.ID, 0)
	_, e = f.store.Confirmation(ctx, f.customer, o.ID)
	wantProblem(t, e, "payment_confirmation_pending")
	p.session.PaymentStatus = "paid"
	p.session.Total++
	wantStatus(t, racketEvent(f, "evt_wrong", "checkout.session.async_payment_succeeded", "acct_stringer", "cs_racket"), 503)
	p.session.Total--
	for i := 0; i < 2; i++ {
		wantStatus(t, racketEvent(f, "evt_paid", "checkout.session.async_payment_succeeded", "acct_stringer", "cs_racket"), 200)
	}
	statuses := make(chan int, 16)
	for i := 0; i < 16; i++ {
		go func(n int) {
			statuses <- racketEvent(f, fmt.Sprintf("evt_parallel_%d", n), "checkout.session.completed", "acct_stringer", "cs_racket").Code
		}(i)
	}
	for i := 0; i < 16; i++ {
		if status := <-statuses; status != 200 {
			t.Fatalf("concurrent webhook failed: %d", status)
		}
	}
	wantStatus(t, racketEvent(f, "evt_expiry_after_payment", "checkout.session.expired", "acct_stringer", "cs_racket"), 200)
	saved, _ = f.store.GetOrder(ctx, f.customer, o.ID)
	if saved.Status != "placed" || saved.PaymentStatus != "paid" || len(saved.PaymentEvents) != 1 {
		t.Fatal("duplicate payment event", saved)
	}
	confirmation, e := f.store.Confirmation(ctx, f.customer, o.ID)
	if e != nil || confirmation.OnlinePaymentRecordedAt == nil || !confirmation.OnlinePaymentRecordedAt.Equal(saved.PaymentEvents[0].CreatedAt) || string(confirmation.Snapshot) != string(originalSnapshot) {
		t.Fatalf("verified confirmation did not preserve the saved booking: %+v, %v", confirmation, e)
	}
	wantStatus(t, f.request(t, http.MethodGet, confirmationPath, nil, f.customer, nil), http.StatusOK)
	wantStatus(t, f.request(t, http.MethodGet, confirmationPath, nil, f.other, nil), http.StatusNotFound)
	wantOnlineBookingNotifications(t, f, o.ID, 1)
	for _, status := range []string{"accepted", "received", "in_progress"} {
		if _, e = f.store.UpdateStatus(ctx, f.owner, o.ID, status); e != nil {
			t.Fatal(e)
		}
	}
	p.charge = RacketCharge{PaymentIntent: "pi_racket", Amount: o.TotalCents, Refunded: o.TotalCents, Currency: "eur", Metadata: map[string]string{"order_id": o.ID}}
	wantStatus(t, racketEvent(f, "evt_refund", "charge.refunded", "acct_stringer", "ch_racket"), 200)
	wantStatus(t, racketEvent(f, "evt_late_paid", "checkout.session.completed", "acct_stringer", "cs_racket"), 200)
	saved, _ = f.store.GetOrder(ctx, f.customer, o.ID)
	if saved.PaymentStatus != "refunded" {
		t.Fatal("late paid event undid refund")
	}
	refunded, e := f.store.Confirmation(ctx, f.customer, o.ID)
	if e != nil || refunded.OnlinePaymentRecordedAt == nil || !refunded.OnlinePaymentRecordedAt.Equal(*confirmation.OnlinePaymentRecordedAt) || string(refunded.Snapshot) != string(originalSnapshot) {
		t.Fatalf("refund changed the historical confirmation: %+v, %v", refunded, e)
	}
	wantStatus(t, racketEvent(f, "evt_dispute", "charge.dispute.created", "acct_stringer", "dp_racket"), 200)
	saved, _ = f.store.GetOrder(ctx, f.customer, o.ID)
	if !strings.Contains(saved.PaymentEvents[len(saved.PaymentEvents)-1].Reason, "dispute") {
		t.Fatal("dispute not recorded")
	}
}
func TestIntegrationExpiredCheckoutReleasesStockOnce(t *testing.T) {
	f, p := paymentFixture(t)
	ctx := context.Background()
	grip, stock := gripFixture(t, f, 1)
	f.booking.GripProductID = grip.ID
	o := onlineOrder(t, f)
	booking := f.booking
	booking.PaymentMethod = "online"
	quotePath := "/stringers/" + f.shop.ID + "/quotes"
	checkoutPath := "/orders/" + o.ID + "/payment-checkout"
	for i := 0; i < 2; i++ {
		checkout := f.request(t, http.MethodPost, checkoutPath, struct{}{}, f.customer, nil)
		wantStatus(t, checkout, http.StatusCreated)
		var redirect RedirectURL
		if err := json.Unmarshal(checkout.Body.Bytes(), &redirect); err != nil || redirect.URL == "" || redirect.URL != p.session.URL {
			t.Fatalf("checkout did not return the open session: %+v, %v", redirect, err)
		}
	}
	if len(p.keys) != 1 {
		t.Fatalf("reopened an active checkout: %v", p.keys)
	}
	assertStringLedger(t, f, f.lot.ID, 1, 1)
	assertGripLedger(t, f, stock.InventoryID, 1, 1)
	blockedQuote := f.request(t, http.MethodPost, quotePath, booking, f.other, nil)
	wantStatus(t, blockedQuote, http.StatusConflict)
	if !strings.Contains(blockedQuote.Body.String(), "out_of_stock") {
		t.Fatalf("expected the open checkout to block another customer's quote: %s", blockedQuote.Body.String())
	}

	_, err := f.store.Pool.Exec(ctx, `INSERT INTO order_checkout_attempts(order_id,account_id,session_id,expires_at,resolved)
		VALUES($1,'acct_stringer','cs_previous',now(),true)`, o.ID)
	if err != nil {
		t.Fatal(err)
	}
	current := p.session
	p.session.ID, p.session.Status = "cs_previous", "expired"
	wantStatus(t, racketEvent(f, "evt_old_expiry", "checkout.session.expired", "acct_stringer", "cs_previous"), 200)
	assertStringLedger(t, f, f.lot.ID, 1, 1)
	assertGripLedger(t, f, stock.InventoryID, 1, 1)
	inbox := Filters{Page: 1, PageSize: 10}
	beforeExpiry, err := f.store.Notifications(ctx, f.customer, inbox)
	if err != nil || beforeExpiry.Total != 0 {
		t.Fatalf("older expiry should not notify the customer: %+v, %v", beforeExpiry, err)
	}
	p.session = current
	p.session.Status = "expired"
	p.session.Total++
	wantStatus(t, racketEvent(f, "evt_expiry", "checkout.session.expired", "acct_stringer", "cs_racket"), 503)
	assertStringLedger(t, f, f.lot.ID, 1, 1)
	p.session.Total--
	for _, event := range []string{"evt_expiry", "evt_expiry", "evt_duplicate_expiry"} {
		wantStatus(t, racketEvent(f, event, "checkout.session.expired", "acct_stringer", "cs_racket"), 200)
	}
	assertStringLedger(t, f, f.lot.ID, 1, 0)
	assertGripLedger(t, f, stock.InventoryID, 1, 0)

	saved, err := f.store.GetOrder(ctx, f.customer, o.ID)
	if err != nil || saved.Status != "cancelled" || saved.PaymentStatus != "unpaid" ||
		len(saved.Events) != 2 || len(saved.PaymentEvents) != 1 {
		t.Fatalf("unexpected order after expiry: %+v, %v", saved, err)
	}
	_, err = f.store.StartOrderPayment(ctx, f.customer, o.ID)
	wantProblem(t, err, "checkout_not_allowed")
	wantOnlineBookingNotifications(t, f, o.ID, 0)
	customerInbox, err := f.store.Notifications(ctx, f.customer, inbox)
	if err != nil || len(customerInbox.Data) != 1 || customerInbox.UnreadCount != 1 {
		t.Fatalf("expected one unread expiry notice: %+v, %v", customerInbox, err)
	}
	notice := customerInbox.Data[0]
	if notice.OrderID != o.ID || notice.ForStringer || notice.Kind != "status" ||
		notice.Title != "Checkout expired and your booking was cancelled" {
		t.Fatalf("unexpected expiry notice: %+v", notice)
	}
	workshopInbox, err := f.store.Notifications(ctx, f.owner, inbox)
	if err != nil || workshopInbox.Total != 0 {
		t.Fatalf("workshop should not be notified about an unpaid expiry: %+v, %v", workshopInbox, err)
	}
	nextQuote := f.request(t, http.MethodPost, quotePath, booking, f.other, nil)
	wantStatus(t, nextQuote, http.StatusCreated)
	var quote Quote
	if err := json.Unmarshal(nextQuote.Body.Bytes(), &quote); err != nil {
		t.Fatal(err)
	}
	if _, _, err := f.store.CreateOrder(ctx, f.other, quote.ID, "after-expiry-booking-key"); err != nil {
		t.Fatalf("another customer could not book the released stock: %v", err)
	}
	wantStatus(t, racketEvent(f, "evt_expiry_after_rebooking", "checkout.session.expired", "acct_stringer", "cs_racket"), http.StatusOK)
	assertStringLedger(t, f, f.lot.ID, 1, 1)
	assertGripLedger(t, f, stock.InventoryID, 1, 1)
}

func TestIntegrationOnlineCheckoutProcessingKeepsStockReserved(t *testing.T) {
	f, p := paymentFixture(t)
	o := onlineOrder(t, f)
	orderPath := "/orders/" + o.ID
	wantStatus(t, f.request(t, http.MethodPost, orderPath+"/payment-checkout", struct{}{}, f.customer, nil), http.StatusCreated)

	p.session.Status = "complete"
	cancel := map[string]string{"status": "cancelled"}
	cancellation := f.request(t, http.MethodPatch, orderPath+"/status", cancel, f.customer, nil)
	wantStatus(t, cancellation, http.StatusConflict)
	if !strings.Contains(cancellation.Body.String(), "payment_processing") {
		t.Fatalf("expected cancellation to wait for Stripe: %s", cancellation.Body.String())
	}
	booking := f.booking
	booking.PaymentMethod = "online"
	wantStatus(t, f.request(t, http.MethodPost, "/stringers/"+f.shop.ID+"/quotes", booking, f.other, nil), http.StatusConflict)
}

func TestIntegrationCancelOnlineCheckoutExpiresBeforeReleasingStock(t *testing.T) {
	f, p := paymentFixture(t)
	grip, _ := gripFixture(t, f, 1)
	f.booking.GripProductID = grip.ID
	o := onlineOrder(t, f)
	booking := f.booking
	booking.PaymentMethod = "online"
	orderPath := "/orders/" + o.ID
	quotePath := "/stringers/" + f.shop.ID + "/quotes"
	wantStatus(t, f.request(t, http.MethodPost, orderPath+"/payment-checkout", struct{}{}, f.customer, nil), http.StatusCreated)
	cancel := map[string]string{"status": "cancelled"}
	wantStatus(t, f.request(t, http.MethodPatch, orderPath+"/status", cancel, f.customer, nil), http.StatusOK)
	if p.session.Status != "expired" {
		t.Fatal("cancellation did not expire the checkout")
	}

	nextQuote := f.request(t, http.MethodPost, quotePath, booking, f.other, nil)
	wantStatus(t, nextQuote, http.StatusCreated)
	var quote Quote
	if err := json.Unmarshal(nextQuote.Body.Bytes(), &quote); err != nil {
		t.Fatal(err)
	}
	wantStatus(t, f.request(t, http.MethodPost, "/orders", map[string]string{"quote_id": quote.ID}, f.other,
		map[string]string{"Idempotency-Key": "after-cancellation-booking-key"}), http.StatusCreated)

	for _, event := range []string{"evt_after_cancellation", "evt_after_cancellation", "evt_duplicate_after_cancellation"} {
		wantStatus(t, racketEvent(f, event, "checkout.session.expired", "acct_stringer", "cs_racket"), http.StatusOK)
	}
	wantStatus(t, f.request(t, http.MethodPost, quotePath, booking, f.customer, nil), http.StatusConflict)
}

func TestIntegrationStringerCancelsPaidBookingAndStripeRecordsRefund(t *testing.T) {
	f, p := paymentFixture(t)
	ctx := context.Background()
	o := onlineOrder(t, f)
	if _, err := f.store.StartOrderPayment(ctx, f.customer, o.ID); err != nil {
		t.Fatal(err)
	}
	p.session.Status = "complete"
	p.session.PaymentStatus = "paid"
	p.session.PaymentIntent = "pi_racket"
	wantStatus(t, racketEvent(f, "evt_paid_before_cancel", "checkout.session.completed", "acct_stringer", "cs_racket"), 200)
	assertStringLedger(t, f, f.lot.ID, 1, 1)

	cancelled, err := f.store.UpdateStatus(ctx, f.owner, o.ID, "cancelled")
	if err != nil || cancelled.Status != "cancelled" || cancelled.PaymentStatus != "paid" {
		t.Fatalf("cancelling must preserve the recorded payment: %+v, %v", cancelled, err)
	}
	assertStringLedger(t, f, f.lot.ID, 1, 0)
	_, err = f.store.StartOrderPayment(ctx, f.customer, o.ID)
	wantProblem(t, err, "checkout_not_allowed")

	p.charge = RacketCharge{PaymentIntent: "pi_racket", Amount: o.TotalCents, Currency: "eur", Metadata: map[string]string{"order_id": o.ID}}
	p.charge.Refunded = o.TotalCents / 2
	wantStatus(t, racketEvent(f, "evt_partial_after_cancel", "charge.refunded", "acct_stringer", "ch_racket"), 200)
	partiallyRefunded, err := f.store.GetOrder(ctx, f.customer, o.ID)
	if err != nil || partiallyRefunded.Status != "cancelled" || partiallyRefunded.PaymentStatus != "partially_refunded" {
		t.Fatalf("expected a cancelled order with a partial refund: %+v, %v", partiallyRefunded, err)
	}
	p.charge.Refunded = o.TotalCents
	for i := 0; i < 2; i++ {
		wantStatus(t, racketEvent(f, "evt_full_after_cancel", "charge.refunded", "acct_stringer", "ch_racket"), 200)
	}
	refunded, err := f.store.GetOrder(ctx, f.customer, o.ID)
	if err != nil || refunded.Status != "cancelled" || refunded.PaymentStatus != "refunded" || len(refunded.PaymentEvents) != 3 {
		t.Fatalf("expected exactly one full refund update: %+v, %v", refunded, err)
	}
	assertStringLedger(t, f, f.lot.ID, 1, 0)
}

func TestRacketProviderUsesAccountsV2AndScopedCheckout(t *testing.T) {
	calls := 0
	const returnURL = "https://app.test/manage?payments=return"
	p := &StripeRacketPayments{Key: "rk_test_fixture", Client: &http.Client{Transport: billingTransport(func(r *http.Request) (*http.Response, error) {
		calls++
		if r.Header.Get("Stripe-Version") != "2026-10-28.endive" {
			t.Fatal("unpinned API")
		}
		raw, _ := io.ReadAll(r.Body)
		response := `{"id":"acct_fixture","livemode":false}`
		switch r.URL.Path {
		case "/v2/core/accounts":
			var body map[string]any
			if json.Unmarshal(raw, &body) != nil || body["dashboard"] != "full" || body["type"] != nil {
				t.Fatal("invalid v2 account config", string(raw))
			}
		case "/v2/core/account_links":
			var body struct {
				Account string `json:"account"`
				UseCase struct {
					Type       string                     `json:"type"`
					Onboarding map[string]json.RawMessage `json:"account_onboarding"`
				} `json:"use_case"`
			}
			if err := json.Unmarshal(raw, &body); err != nil {
				t.Fatal(err)
			}
			fields := body.UseCase.Onboarding
			if body.Account != "acct_fixture" || body.UseCase.Type != "account_onboarding" ||
				fields["configurations"] != nil || string(fields["return_url"]) != `"`+returnURL+`"` ||
				string(fields["refresh_url"]) != `"`+returnURL+`"` {
				t.Fatal("invalid v2 onboarding request", string(raw))
			}
			response = `{"url":"https://connect.stripe.com/setup/test"}`
		case "/v1/checkout/sessions":
			if r.Header.Get("Stripe-Account") != "acct_fixture" {
				t.Fatal("unscoped checkout")
			}
			body := string(raw)
			if strings.Contains(body, "payment_method_types") || strings.Contains(body, "application_fee_amount") || !strings.Contains(body, "unit_amount%5D=2599") {
				t.Fatal("unsafe checkout", body)
			}
			response = `{"id":"cs_fixture"}`
		default:
			t.Fatalf("unexpected request path %s", r.URL.Path)
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(response)), Header: http.Header{}}, nil
	})}}
	if _, e := p.CreateAccount(context.Background(), "business", "Name"); e != nil {
		t.Fatal(e)
	}
	if link, err := p.Onboard(context.Background(), "acct_fixture", returnURL); err != nil || link != "https://connect.stripe.com/setup/test" {
		t.Fatalf("expected a Stripe onboarding link, got %q (%v)", link, err)
	}
	if _, e := p.CreateCheckout(context.Background(), "acct_fixture", Order{ID: "order", TotalCents: 2599}, "attempt", "https://app.test", time.Now().Add(time.Hour)); e != nil {
		t.Fatal(e)
	}
	if calls != 3 {
		t.Fatal(calls)
	}
}

func TestIntegrationPaymentWebhookRejectsUnsignedAndForeignAccountEvents(t *testing.T) {
	f, p := paymentFixture(t)
	ctx := context.Background()
	o := onlineOrder(t, f)
	if _, e := f.store.StartOrderPayment(ctx, f.customer, o.ID); e != nil {
		t.Fatal(e)
	}
	p.session.Status = "complete"
	p.session.PaymentStatus = "paid"
	p.session.PaymentIntent = "pi_racket"
	req := httptest.NewRequest("POST", "http://api.test/api/v1/payments/stripe/webhook", strings.NewReader(`{"id":"evt_forged"}`))
	res := httptest.NewRecorder()
	Router(f.store, "http://localhost:5173").ServeHTTP(res, req)
	wantStatus(t, res, 400)
	wantStatus(t, racketEvent(f, "evt_foreign", "checkout.session.completed", "acct_other", "cs_racket"), 200)
	saved, e := f.store.GetOrder(ctx, f.customer, o.ID)
	if e != nil || saved.PaymentStatus != "unpaid" {
		t.Fatal("foreign event changed payment", saved, e)
	}
	wantStatus(t, racketEvent(f, "evt_real", "checkout.session.completed", "acct_stringer", "cs_racket"), 200)
	for _, status := range []string{"accepted", "received"} {
		if _, e = f.store.UpdateStatus(ctx, f.owner, o.ID, status); e != nil {
			t.Fatal(e)
		}
	}
	p.charge = RacketCharge{PaymentIntent: "pi_racket", Amount: o.TotalCents, Currency: "eur", Metadata: map[string]string{"order_id": o.ID}}
	wantStatus(t, racketEvent(f, "evt_disputed", "charge.dispute.created", "acct_stringer", "dp_racket"), 200)
	saved, e = f.store.GetOrder(ctx, f.customer, o.ID)
	if e != nil || !saved.PaymentReviewRequired {
		t.Fatal("missing dispute guard", saved, e)
	}
	if _, e = f.store.UpdateStatus(ctx, f.owner, o.ID, "in_progress"); e == nil {
		t.Fatal("disputed payment started work")
	}
	// Owner refresh and thin account events use current capability state.
	f.store.Payments.AccountWebhookSecret = "whsec_accounts"
	p.account.Configuration.Merchant.Capabilities.CardPayments.Status = "inactive"
	raw := `{"id":"evt_account","type":"v2.core.account[configuration.merchant].updated","livemode":false,"related_object":{"id":"acct_stringer"}}`
	req = httptest.NewRequest("POST", "http://api.test/api/v1/payments/stripe/webhook", strings.NewReader(raw))
	req.Header.Set("Stripe-Signature", signature([]byte(raw), time.Now()))
	res = httptest.NewRecorder()
	Router(f.store, "http://localhost:5173").ServeHTTP(res, req)
	wantStatus(t, res, 400)
	req = httptest.NewRequest("POST", "http://api.test/api/v1/payments/stripe/webhook", strings.NewReader(raw))
	req.Header.Set("Stripe-Signature", signatureWithSecret([]byte(raw), time.Now(), "whsec_accounts"))
	res = httptest.NewRecorder()
	Router(f.store, "http://localhost:5173").ServeHTTP(res, req)
	wantStatus(t, res, 200)
	options, e := f.store.paymentOptions(ctx, f.store.Pool, f.shop.ID)
	if e != nil || options.OnlineAvailable {
		t.Fatal("revoked capability still advertised", options, e)
	}
}

func TestIntegrationCardDisputeAndOrderSupportResolveSeparately(t *testing.T) {
	f, p := paymentFixture(t)
	ctx := context.Background()
	order := onlineOrder(t, f)
	if _, err := f.store.StartOrderPayment(ctx, f.customer, order.ID); err != nil {
		t.Fatal(err)
	}
	p.session.Status = "complete"
	p.session.PaymentStatus = "paid"
	p.session.PaymentIntent = "pi_racket"
	p.charge = RacketCharge{PaymentIntent: "pi_racket", Amount: order.TotalCents, Currency: "eur", Metadata: map[string]string{"order_id": order.ID}}
	wantStatus(t, racketEvent(f, "evt_paid_before_dispute", "checkout.session.completed", "acct_stringer", "cs_racket"), http.StatusOK)
	for i := 0; i < 2; i++ {
		wantStatus(t, racketEvent(f, "evt_open_dispute", "charge.dispute.created", "acct_stringer", "dp_racket"), http.StatusOK)
	}

	saved, err := f.store.GetOrder(ctx, f.customer, order.ID)
	if err != nil || saved.PaymentStatus != "paid" || !saved.PaymentReviewRequired || len(saved.PaymentEvents) != 2 {
		t.Fatalf("expected a paid order with one dispute entry and active review: %+v, %v", saved, err)
	}
	queue, err := f.store.CaseList(ctx, f.admin, true, 1)
	if err != nil || len(queue) != 0 {
		t.Fatalf("payment dispute unexpectedly created a support case: %+v, %v", queue, err)
	}
	report := CaseInput{
		Kind: "order", OrderID: order.ID, Location: "/orders/" + order.ID,
		Details: "Please help with the payment dispute on this booking.", GoodFaith: true,
	}
	res := f.request(t, http.MethodPost, "/me/cases", report, f.customer, map[string]string{"Idempotency-Key": "dispute-support-test-key"})
	wantStatus(t, res, http.StatusCreated)
	queue, err = f.store.CaseList(ctx, f.admin, true, 1)
	if err != nil || len(queue) != 1 || queue[0].OrderID != order.ID {
		t.Fatalf("expected one linked support case: %+v, %v", queue, err)
	}
	caseID := queue[0].ID
	if _, err = f.store.ActCase(ctx, f.admin, caseID, CaseAction{
		Version: queue[0].Version, Status: "resolved", Reason: "The stringer is following up through Stripe.",
	}, false); err != nil {
		t.Fatal(err)
	}
	inbox, err := f.store.CaseInbox(ctx, f.customer)
	if err != nil || len(inbox) != 1 || inbox[0].CaseID != caseID {
		t.Fatalf("customer did not receive the support update: %+v, %v", inbox, err)
	}

	_, err = f.store.UpdateStatus(ctx, f.owner, order.ID, "accepted")
	wantProblem(t, err, "online_payment_required")
	p.disputeStatus = "won"
	wantStatus(t, racketEvent(f, "evt_dispute_closed", "charge.dispute.closed", "acct_stringer", "dp_racket"), http.StatusOK)
	saved, err = f.store.GetOrder(ctx, f.customer, order.ID)
	if err != nil || saved.PaymentStatus != "paid" || saved.PaymentReviewRequired {
		t.Fatalf("expected the won dispute to clear review: %+v, %v", saved, err)
	}
	if _, err = f.store.UpdateStatus(ctx, f.owner, order.ID, "accepted"); err != nil {
		t.Fatal(err)
	}
}

func TestIntegrationRefundBeforeCheckoutEventDoesNotRegress(t *testing.T) {
	f, p := paymentFixture(t)
	ctx := context.Background()
	o := onlineOrder(t, f)
	if _, e := f.store.StartOrderPayment(ctx, f.customer, o.ID); e != nil {
		t.Fatal(e)
	}
	p.session.Status = "complete"
	p.session.PaymentStatus = "paid"
	p.session.PaymentIntent = "pi_racket"
	p.charge = RacketCharge{PaymentIntent: "pi_racket", Amount: o.TotalCents, Refunded: o.TotalCents, Currency: "eur"}
	stale := p.charge
	stale.Refunded = 1
	p.staleChargeOnce = &stale
	wantStatus(t, racketEvent(f, "evt_refund_first", "charge.refunded", "acct_stringer", "ch_racket"), 200)
	wantStatus(t, racketEvent(f, "evt_paid_later", "checkout.session.completed", "acct_stringer", "cs_racket"), 200)
	saved, e := f.store.GetOrder(ctx, f.customer, o.ID)
	if e != nil || saved.PaymentStatus != "refunded" {
		t.Fatal("refund-first event lost", saved, e)
	}
	confirmation, e := f.store.Confirmation(ctx, f.customer, o.ID)
	if e != nil || confirmation.OnlinePaymentRecordedAt == nil || !confirmation.OnlinePaymentRecordedAt.Equal(saved.PaymentEvents[0].CreatedAt) {
		t.Fatalf("refund-first booking lost its historical payment record: %+v, %v", confirmation, e)
	}
	wantOnlineBookingNotifications(t, f, o.ID, 0)
}

func TestIntegrationOnlineBookingNotificationWaitsForPaymentReview(t *testing.T) {
	f, p := paymentFixture(t)
	ctx := context.Background()
	o := onlineOrder(t, f)
	if _, e := f.store.StartOrderPayment(ctx, f.customer, o.ID); e != nil {
		t.Fatal(e)
	}
	p.session.Status = "complete"
	p.session.PaymentIntent = "pi_racket"
	p.charge = RacketCharge{PaymentIntent: "pi_racket", Amount: o.TotalCents, Currency: "eur"}
	wantStatus(t, racketEvent(f, "evt_dispute_first", "charge.dispute.created", "acct_stringer", "dp_racket"), 200)
	saved, e := f.store.GetOrder(ctx, f.customer, o.ID)
	if e != nil || saved.PaymentStatus != "unpaid" || !saved.PaymentReviewRequired {
		t.Fatalf("unpaid dispute state: %+v, %v", saved, e)
	}
	response := f.request(t, http.MethodPost, "/orders/"+o.ID+"/payment-checkout", struct{}{}, f.customer, nil)
	wantStatus(t, response, http.StatusConflict)
	if !strings.Contains(response.Body.String(), "payment_under_review") {
		t.Fatal("expected a payment review error", response.Body.String())
	}
	p.session.PaymentStatus = "paid"
	wantStatus(t, racketEvent(f, "evt_paid_under_review", "checkout.session.async_payment_succeeded", "acct_stringer", "cs_racket"), 200)
	_, e = f.store.UpdateStatus(ctx, f.owner, o.ID, "accepted")
	wantProblem(t, e, "online_payment_required")
	wantOnlineBookingNotifications(t, f, o.ID, 0)
	p.disputeStatus = "won"
	wantStatus(t, racketEvent(f, "evt_dispute_won", "charge.dispute.closed", "acct_stringer", "dp_racket"), 200)
	wantStatus(t, racketEvent(f, "evt_dispute_won_repeated", "charge.dispute.closed", "acct_stringer", "dp_racket"), 200)
	wantOnlineBookingNotifications(t, f, o.ID, 1)
	if _, e = f.store.UpdateStatus(ctx, f.owner, o.ID, "accepted"); e != nil {
		t.Fatal(e)
	}
}
