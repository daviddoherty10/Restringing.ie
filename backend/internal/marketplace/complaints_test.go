package marketplace

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
)

func TestIntegrationAdminCaseQueuePrioritizesOpenReports(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	report := CaseInput{
		Kind: "listing", StringerID: f.shop.ID, Location: "Test listing",
		Details: "Test report for queue ordering.", GoodFaith: true,
	}
	open, err := f.store.SubmitCase(ctx, f.customer, report, "open-report-test-key", false)
	if err != nil {
		t.Fatal(err)
	}
	closed, err := f.store.SubmitCase(ctx, f.customer, report, "closed-report-test-key", false)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = f.store.ActCase(ctx, f.admin, closed.ID, CaseAction{
		Version: 1, Status: "resolved", Reason: "Test report resolved.",
	}, false); err != nil {
		t.Fatal(err)
	}
	adminQueue, err := f.store.CaseList(ctx, f.admin, true, 1)
	if err != nil || len(adminQueue) != 2 || adminQueue[0].ID != open.ID {
		t.Fatalf("admin queue did not put the open report first: %v", err)
	}
	customerHistory, err := f.store.CaseList(ctx, f.customer, false, 1)
	if err != nil || len(customerHistory) != 2 || customerHistory[0].ID != closed.ID {
		t.Fatalf("customer history did not keep newest reports first: %v", err)
	}
}

func TestIntegrationCasePrivacyAppealAndPublicNotice(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	in := CaseInput{Kind: "listing", StringerID: f.shop.ID, Location: "TEST listing location", Details: "TEST disputed listing facts", GoodFaith: true}
	r, e := f.store.SubmitCase(ctx, f.customer, in, "complaint-listing-test-key", false)
	if e != nil {
		t.Fatal(e)
	}
	again, e := f.store.SubmitCase(ctx, f.customer, in, "complaint-listing-test-key", false)
	if e != nil || again.ID != r.ID {
		t.Fatal("retry", e)
	}
	other, e := f.store.CaseList(ctx, f.other, false, 1)
	if e != nil || len(other) != 0 {
		t.Fatal("private report leaked", e)
	}
	if _, e = f.store.ActCase(ctx, f.customer, r.ID, CaseAction{Version: 1, Status: "resolved", Reason: "unauthorised"}, false); e == nil {
		t.Fatal("customer decision")
	}
	d, e := f.store.ActCase(ctx, f.admin, r.ID, CaseAction{Version: 1, Status: "resolved", Reason: "TEST reviewed; contact support for next steps"}, false)
	if e != nil {
		t.Fatal(e)
	}
	inbox, e := f.store.CaseInbox(ctx, f.customer)
	if e != nil || len(inbox) != 1 {
		t.Fatal("notification", e)
	}
	d, e = f.store.ActCase(ctx, f.customer, r.ID, CaseAction{Version: d.Version, Reason: "Please independently review TEST evidence"}, true)
	if e != nil {
		t.Fatal(e)
	}
	if _, e = f.store.ActCase(ctx, f.admin, r.ID, CaseAction{Version: d.Version, Status: "resolved", Reason: "same reviewer"}, false); e == nil {
		t.Fatal("same appeal reviewer")
	}
	notice := CaseInput{Kind: "unlawful_content", Location: "TEST exact content location", Details: "TEST grounds", Contact: "test@example.invalid", GoodFaith: true}
	if _, e = f.store.SubmitCase(ctx, Actor{}, notice, "public-notice-test-key", true); e != nil {
		t.Fatal(e)
	}
	if _, e = f.store.SubmitCase(ctx, Actor{}, in, "public-listing-invalid-key", true); e == nil {
		t.Fatal("public private complaint")
	}
}

func TestIntegrationCustomerReportsFromOrderTracking(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	quote, err := f.store.CreateQuote(ctx, f.customer, f.shop.ID, f.booking)
	if err != nil {
		t.Fatal(err)
	}
	order, _, err := f.store.CreateOrder(ctx, f.customer, quote.ID, "support-rehearsal-order-key")
	if err != nil {
		t.Fatal(err)
	}
	report := CaseInput{
		Kind: "order", OrderID: order.ID, Location: "/orders/" + order.ID,
		Details: "The test racket was unavailable at the agreed collection time.", GoodFaith: true,
	}
	headers := map[string]string{"Idempotency-Key": "support-rehearsal-report-key"}
	wantStatus(t, f.request(t, http.MethodPost, "/me/cases", report, f.other, headers), http.StatusNotFound)
	wantStatus(t, f.request(t, http.MethodPost, "/me/cases", report, f.owner, headers), http.StatusForbidden)

	response := f.request(t, http.MethodPost, "/me/cases", report, f.customer, headers)
	wantStatus(t, response, http.StatusCreated)
	var receipt CaseReceipt
	if err := json.Unmarshal(response.Body.Bytes(), &receipt); err != nil || receipt.ID == "" {
		t.Fatalf("report returned no case reference: %v", err)
	}
	retry := f.request(t, http.MethodPost, "/me/cases", report, f.customer, headers)
	wantStatus(t, retry, http.StatusCreated)
	if retry.Body.String() != response.Body.String() {
		t.Fatal("retry changed the case receipt")
	}

	queue, err := f.store.CaseList(ctx, f.admin, true, 1)
	if err != nil || len(queue) != 1 || queue[0].ID != receipt.ID ||
		queue[0].OrderID != order.ID || queue[0].StringerID != f.shop.ID {
		t.Fatalf("admin queue did not contain exactly one report for this order: %v", err)
	}
	if _, err := f.store.ActCase(ctx, f.admin, receipt.ID, CaseAction{
		Version: queue[0].Version, Status: "resolved", Reason: "The test customer was offered another collection time.",
	}, false); err != nil {
		t.Fatal(err)
	}
	inbox, err := f.store.CaseInbox(ctx, f.customer)
	if err != nil || len(inbox) != 1 || inbox[0].CaseID != receipt.ID {
		t.Fatalf("customer did not receive a case update: %v", err)
	}
}
