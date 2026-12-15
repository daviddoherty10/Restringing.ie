package marketplace

import (
	"context"
	"encoding/json"
	"testing"
)

func TestIntegrationStringerOnboardingThroughFirstOnlineBooking(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	s := f.store
	s.EnforceTrader = true
	s.RequireOnlinePayment = true
	provider := newPaymentProvider()
	s.Payments = &RacketPayments{Provider: provider, FrontendOrigin: "https://app.test", WebhookSecret: "whsec_test"}

	profile := ProfileInput{Name: "Fictional onboarding workshop", Area: "Rathmines", County: "Dublin"}
	business, err := s.Apply(ctx, f.owner, profile)
	if err != nil {
		t.Fatal(err)
	}
	_, err = s.GetStringer(ctx, business.ID)
	wantProblem(t, err, "not_found")
	_, err = s.Review(ctx, f.admin, business.ID, "approved", "Fictional launch rehearsal")
	wantProblem(t, err, "trader_verification_required")

	identity := testLegalDocument().Trader
	identity.Name = profile.Name
	identity.Email = "bookings@example.invalid"
	trader, err := s.SubmitTrader(ctx, f.owner, business.ID, TraderSubmission{Document: TraderDocument{
		LegalName: "Fictional private business name", BusinessType: "sole_trader",
		Address: "Fictional private address", Email: "private@example.invalid",
		Phone: "Fictional private phone", Public: identity, Declaration: true,
	}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.ReviewTrader(ctx, f.admin, business.ID, TraderReview{
		Version: trader.Version, Status: "verified", Reason: "Fictional identity and contact checked",
		IdentityChecked: true, ContactChecked: true,
	}); err != nil {
		t.Fatal(err)
	}

	_, service, _, _ := pricingFixture()
	if _, err = s.SaveService(ctx, f.owner, business.ID, service); err != nil {
		t.Fatal(err)
	}
	if _, err = s.SaveInventory(ctx, f.owner, business.ID, f.variant.ID, f.variant.MaterialPriceCents, true, true); err != nil {
		t.Fatal(err)
	}
	lot, err := s.AddLot(ctx, f.owner, business.ID, f.variant.ID, "set", 1, 12000)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.Review(ctx, f.admin, business.ID, "approved", "Fictional launch rehearsal"); err != nil {
		t.Fatal(err)
	}
	listing, err := s.GetStringer(ctx, business.ID)
	if err != nil || listing.BookingAvailable || listing.PublicIdentity == nil || *listing.PublicIdentity != identity {
		t.Fatalf("approved listing should show verified public contact and remain paused: %+v, %v", listing, err)
	}

	profile.AcceptingOrders = true
	if _, err = s.UpdateProfile(ctx, f.owner, business.ID, profile); err != nil {
		t.Fatal(err)
	}
	listing, err = s.GetStringer(ctx, business.ID)
	if err != nil || listing.BookingAvailable {
		t.Fatalf("booking should stay closed until Stripe is ready and enabled: %+v, %v", listing, err)
	}
	if _, err = s.StartPaymentOnboarding(ctx, f.owner, business.ID); err != nil {
		t.Fatal(err)
	}
	if _, err = s.SavePaymentSettings(ctx, f.owner, business.ID, PaymentSettingsInput{OnlineEnabled: true}); err != nil {
		t.Fatal(err)
	}
	listing, err = s.GetStringer(ctx, business.ID)
	if err != nil || !listing.BookingAvailable {
		t.Fatalf("ready listing should accept bookings: %+v, %v", listing, err)
	}

	s.EnforceLegal = true
	terms := testLegalDocument()
	terms.Trader = identity
	published, err := s.PublishLegal(ctx, f.admin, business.ID, terms)
	if err != nil {
		t.Fatal(err)
	}
	disclosure, err := s.CheckoutDisclosure(ctx, business.ID)
	if err != nil || disclosure.Document == nil || disclosure.Document.Trader != identity ||
		disclosure.VersionID != published.VersionID || disclosure.Document.ReviewReference != "" {
		t.Fatalf("checkout must disclose the verified public trader and reviewed version: %+v, %v", disclosure, err)
	}

	booking := f.booking
	booking.PaymentMethod = "online"
	quote, err := s.CreateQuote(ctx, f.customer, business.ID, booking)
	if err != nil {
		t.Fatal(err)
	}
	acceptance := BookingAcceptance{
		VersionID: disclosure.VersionID, Accepted: true, EarlyRequest: true, EarlyAcknowledgement: true,
	}
	order, _, err := s.CreateOrder(ctx, f.customer, quote.ID, "first-strings-onboarding-order", &acceptance)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.StartOrderPayment(ctx, f.customer, order.ID); err != nil {
		t.Fatal(err)
	}
	provider.session.Status, provider.session.PaymentStatus, provider.session.PaymentIntent = "complete", "paid", "pi_racket"
	wantStatus(t, racketEvent(f, "evt_onboarding_paid", "checkout.session.completed", "acct_stringer", "cs_racket"), 200)
	for _, status := range []string{"accepted", "received", "in_progress", "ready", "completed"} {
		if _, err = s.UpdateStatus(ctx, f.owner, order.ID, status); err != nil {
			t.Fatalf("advance to %s: %v", status, err)
		}
	}
	saved, err := s.GetOrder(ctx, f.customer, order.ID)
	if err != nil || saved.Status != "completed" || saved.PaymentStatus != "paid" || saved.TotalCents != quote.TotalCents {
		t.Fatalf("customer should see the completed paid booking at its quoted price: %+v, %v", saved, err)
	}
	assertStringLedger(t, f, lot.ID, 0, 0)
	confirmation, err := s.Confirmation(ctx, f.customer, order.ID)
	if err != nil || confirmation.OrderID != order.ID || confirmation.OnlinePaymentRecordedAt == nil {
		t.Fatalf("customer should have a saved online confirmation: %+v, %v", confirmation, err)
	}
	var snapshot struct {
		Legal      CheckoutDisclosure `json:"legal"`
		Acceptance BookingAcceptance  `json:"acceptance"`
	}
	if err := json.Unmarshal(confirmation.Snapshot, &snapshot); err != nil {
		t.Fatal(err)
	}
	if snapshot.Legal.Document == nil || snapshot.Legal.Document.Trader != identity ||
		snapshot.Legal.VersionID != published.VersionID || snapshot.Legal.Document.ReviewReference != "" ||
		snapshot.Acceptance != acceptance {
		t.Fatalf("confirmation changed the disclosed trader, version or choices: %+v", snapshot)
	}
}
