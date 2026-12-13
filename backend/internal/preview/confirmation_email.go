package preview

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/quotedprintable"
	"strings"
	"time"

	"github.com/daviddoherty10/Restringing.ie/backend/internal/marketplace"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ConfirmationEmail writes a rehearsal draft for the local fixture customer.
func ConfirmationEmail(ctx context.Context, pool *pgxpool.Pool, orderID string, out io.Writer) error {
	if err := checkDatabase(ctx, pool); err != nil {
		return err
	}
	if err := requireDataset(ctx, pool); err != nil {
		return err
	}
	customerID := ID(1)
	var fixtureCustomer bool
	err := pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM users
		WHERE id=$1 AND phone_number=$2 AND phone_verified_at IS NOT NULL AND status='active' AND platform_role='user')`,
		customerID, phone(1)).Scan(&fixtureCustomer)
	if err != nil {
		return err
	}
	if !fixtureCustomer {
		return errors.New("confirmation email preview requires the active fictional customer")
	}

	store := &marketplace.Store{Pool: pool}
	confirmation, err := store.Confirmation(ctx, marketplace.Actor{ID: customerID}, orderID)
	if err != nil {
		return err
	}
	return writeConfirmationEmail(out, confirmation, customerID)
}

func writeConfirmationEmail(out io.Writer, confirmation marketplace.BookingConfirmation, customerID string) error {
	var saved struct {
		Order         marketplace.Order              `json:"order"`
		Legal         marketplace.CheckoutDisclosure `json:"legal"`
		Acceptance    *marketplace.BookingAcceptance `json:"acceptance"`
		WorkNotBefore time.Time                      `json:"work_not_before"`
	}
	if err := json.Unmarshal(confirmation.Snapshot, &saved); err != nil {
		return fmt.Errorf("read saved confirmation: %w", err)
	}
	order := saved.Order
	if order.CustomerID != customerID || order.ID == "" || order.ID != confirmation.OrderID ||
		order.Currency != "EUR" || confirmation.RecordedAt.IsZero() {
		return errors.New("saved confirmation is incomplete or does not belong to the fictional customer")
	}
	if order.PaymentMethod == "online" && confirmation.OnlinePaymentRecordedAt == nil {
		return errors.New("online payment evidence is missing from the confirmation")
	}

	var body strings.Builder
	fmt.Fprintf(&body, "Local rehearsal only. No email was sent.\n\nBooking confirmation\nOrder: %s\nRecorded: %s\n", order.ID, confirmation.RecordedAt.UTC().Format(time.RFC3339))
	if confirmation.OnlinePaymentRecordedAt != nil {
		fmt.Fprintf(&body, "Online payment recorded: %s\nSee the order for the latest payment status.\n", confirmation.OnlinePaymentRecordedAt.UTC().Format(time.RFC3339))
	} else {
		fmt.Fprintln(&body, "Payment arranged on site. This confirmation does not record receipt of payment.")
	}
	configuration := order.Configuration
	fmt.Fprintf(&body, "\nRacket: %s\n", configuration.RacketSnapshot)
	if configuration.Hybrid {
		fmt.Fprintf(&body, "Mains: %s\nCrosses: %s\n", configuration.MainsSnapshot, configuration.CrossesSnapshot)
	} else {
		fmt.Fprintf(&body, "Strings: %s\n", configuration.StringSnapshot)
	}
	fmt.Fprintf(&body, "Knots: %d\n", configuration.Knots)
	if configuration.TensionPending {
		fmt.Fprintln(&body, "Tension: To agree with the stringer")
	} else {
		mains, crosses, unit := configuration.MainsTension, configuration.CrossesTension, "kg"
		if configuration.MainsTensionLB != 0 {
			mains, crosses, unit = configuration.MainsTensionLB, configuration.CrossesTensionLB, "lb"
		}
		fmt.Fprintf(&body, "Tension (mains/crosses): %d.%02d / %d.%02d %s\n", mains/100, mains%100, crosses/100, crosses%100, unit)
	}
	if configuration.GripSnapshot != "" {
		fmt.Fprintf(&body, "Grip: %s\n", configuration.GripSnapshot)
	}
	if configuration.ExpressTurnaroundSnapshot != "" {
		fmt.Fprintf(&body, "Express turnaround: %s\n", configuration.ExpressTurnaroundSnapshot)
	}
	fmt.Fprintln(&body, "\nPrice breakdown")
	for _, line := range order.Breakdown {
		fmt.Fprintf(&body, "%s: EUR %d.%02d\n", line.Label, line.AmountCents/100, line.AmountCents%100)
	}
	fmt.Fprintf(&body, "Total: EUR %d.%02d\n", order.TotalCents/100, order.TotalCents%100)
	if terms := saved.Legal.Document; saved.Legal.Enabled && terms != nil {
		fmt.Fprintf(&body, "\nContracting stringer\n%s\n%s\n%s\n%s\n%s\n\n%s\n%s\n\nTerms of service (%s)\n%s\n\nCancellation and withdrawal\n%s\n",
			terms.Trader.Name, terms.Trader.Address, terms.Trader.Email, terms.Trader.Phone, terms.Trader.TraderStatus,
			terms.PriceNotice, terms.Turnaround, terms.Version, terms.Terms, terms.CancellationNotice)
		if saved.Acceptance != nil && saved.Acceptance.EarlyRequest && saved.Acceptance.EarlyAcknowledgement {
			fmt.Fprintln(&body, "\nEarly start requested and acknowledged at booking.")
		} else if !saved.WorkNotBefore.IsZero() {
			fmt.Fprintf(&body, "\nWork may start from: %s\n", saved.WorkNotBefore.UTC().Format(time.RFC3339))
		}
	} else {
		fmt.Fprintln(&body, "\nNo reviewed booking terms were saved with this preview order.")
	}

	var message strings.Builder
	fmt.Fprintf(&message, "From: bookings@restringing.invalid\r\nTo: customer@restringing.invalid\r\nDate: %s\r\nSubject: Booking confirmation (local preview)\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n", confirmation.RecordedAt.UTC().Format(time.RFC1123Z))
	encoded := quotedprintable.NewWriter(&message)
	if _, err := io.WriteString(encoded, body.String()); err != nil {
		return err
	}
	if err := encoded.Close(); err != nil {
		return err
	}
	_, err := io.WriteString(out, message.String())
	return err
}
