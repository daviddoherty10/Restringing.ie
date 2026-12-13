package preview

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"mime/quotedprintable"
	"net/mail"
	"strings"
	"testing"

	m "github.com/daviddoherty10/Restringing.ie/backend/internal/marketplace"
)

func TestIntegrationPreviewConfirmationEmail(t *testing.T) {
	pool := previewPool(t)
	ctx := context.Background()
	if _, err := Seed(ctx, pool); err != nil {
		t.Fatal(err)
	}
	for _, stmt := range []struct {
		sql string
		id  string
	}{
		{`UPDATE users SET email='private@example.invalid' WHERE id=$1`, ID(1)},
		{`INSERT INTO stringer_payment_settings (stringer_id, online_enabled, account_id, account_live, account_ready)
			VALUES ($1, true, 'acct_fictional', false, true)`, ID(101)},
	} {
		if _, err := pool.Exec(ctx, stmt.sql, stmt.id); err != nil {
			t.Fatal(err)
		}
	}
	store := &m.Store{Pool: pool, EnforceLegal: true, RequireOnlinePayment: true, Payments: &m.RacketPayments{}}
	admin, customer := m.Actor{ID: ID(2), Admin: true}, m.Actor{ID: ID(1)}
	terms := m.LegalDocument{
		Version: "Fictional terms v1", Trader: m.PublicTraderIdentity{
			Name: "Fictional atelier à Dublin", Address: "Fictional address", Email: "trader@example.invalid",
			Phone: "+447700900111", TraderStatus: "Fictional trader",
		},
		Terms: "Original fictional terms.", CancellationNotice: "Fictional cancellation notice",
		PriceNotice: "Fictional price notice", Turnaround: "Fictional turnaround", AcceptanceLabel: "Fictional acceptance",
		EarlyRequestLabel: "Fictional early request", EarlyAcknowledgementLabel: "Fictional early acknowledgement",
		SubmitLabel: "Fictional book button", WithdrawalDays: 14, Reviewed: true, ReviewReference: "Fictional review",
	}
	disclosure, err := store.PublishLegal(ctx, admin, ID(101), terms)
	if err != nil {
		t.Fatal(err)
	}
	booking := m.Booking{
		RacketModelID: ID(3001), StringSource: "stock", VariantID: ID(111002), CrossesVariantID: ID(111003),
		Hybrid: true, Knots: 4, MainsTensionLB: 4833, CrossesTensionLB: 4750, PaymentMethod: "online",
	}
	quote, err := store.CreateQuote(ctx, customer, ID(101), booking)
	if err != nil {
		t.Fatal(err)
	}
	acceptance := &m.BookingAcceptance{VersionID: disclosure.VersionID, Accepted: true}
	order, _, err := store.CreateOrder(ctx, customer, quote.ID, "preview-confirmation-email-test", acceptance)
	if err != nil {
		t.Fatal(err)
	}

	var out bytes.Buffer
	for _, orderID := range []string{order.ID, ID(40008)} {
		if err := ConfirmationEmail(ctx, pool, orderID, &out); err == nil || out.Len() != 0 {
			t.Fatalf("generated email for unpaid or inaccessible order %s", orderID)
		}
	}
	if _, err = pool.Exec(ctx, `WITH paid AS (
		UPDATE orders SET payment_status='paid' WHERE id=$1 RETURNING id
	) INSERT INTO order_payment_events(order_id,from_status,to_status,reason)
		SELECT id,'unpaid','paid','Fictional payment evidence' FROM paid`, order.ID); err != nil {
		t.Fatal(err)
	}
	terms.Version = "Fictional terms v2"
	terms.Terms = "Replacement fictional terms."
	if _, err := store.PublishLegal(ctx, admin, ID(101), terms); err != nil {
		t.Fatal(err)
	}

	if err := ConfirmationEmail(ctx, pool, order.ID, &out); err != nil {
		t.Fatal(err)
	}
	draft := out.String()
	message, err := mail.ReadMessage(strings.NewReader(draft))
	if err != nil {
		t.Fatal(err)
	}
	for field, want := range map[string]string{
		"From": "bookings@restringing.invalid", "To": "customer@restringing.invalid",
		"Content-Type": "text/plain; charset=UTF-8", "Content-Transfer-Encoding": "quoted-printable",
	} {
		if got := message.Header.Get(field); got != want {
			t.Errorf("%s = %q, want %q", field, got, want)
		}
	}
	decoded, err := io.ReadAll(quotedprintable.NewReader(message.Body))
	if err != nil {
		t.Fatal(err)
	}
	body := string(decoded)
	for _, want := range []string{
		"Online payment recorded:", "48.33 / 47.50 lb", order.ID,
		"Mains: " + quote.Configuration.MainsSnapshot, "Crosses: " + quote.Configuration.CrossesSnapshot,
		fmt.Sprintf("Total: EUR %d.%02d", quote.TotalCents/100, quote.TotalCents%100),
		"Fictional atelier à Dublin", "Fictional terms v1", "Original fictional terms.", "Fictional cancellation notice",
	} {
		if !strings.Contains(body, want) {
			t.Errorf("missing %q in rehearsal draft", want)
		}
	}
	for _, absent := range []string{"private@example.invalid", "Replacement fictional terms."} {
		if strings.Contains(body, absent) {
			t.Errorf("rehearsal draft unexpectedly contains %q", absent)
		}
	}

	// The draft is a historical record addressed only to the fixture mailbox.
	for _, step := range []struct {
		name string
		sql  string
		arg  string
	}{
		{"profile email changed", `UPDATE users SET email='updated@example.invalid' WHERE id=$1`, customer.ID},
		{"profile email removed", `UPDATE users SET email=NULL WHERE id=$1`, customer.ID},
		{"booking fully refunded", `WITH refunded AS (
			UPDATE orders SET payment_status='refunded' WHERE id=$1 RETURNING id
		) INSERT INTO order_payment_events(order_id,from_status,to_status,reason)
			SELECT id,'paid','refunded','Fictional refund evidence' FROM refunded`, order.ID},
	} {
		t.Run(step.name, func(t *testing.T) {
			if _, err := pool.Exec(ctx, step.sql, step.arg); err != nil {
				t.Fatal(err)
			}
			var revised bytes.Buffer
			if err := ConfirmationEmail(ctx, pool, order.ID, &revised); err != nil {
				t.Fatal(err)
			}
			if revised.String() != draft {
				t.Fatal("draft changed with live profile or payment status")
			}
		})
	}
}
