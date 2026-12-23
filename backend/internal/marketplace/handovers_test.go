package marketplace

import (
	"context"
	"encoding/json"
	"fmt"
	"testing"
	"time"
)

func TestIntegrationAppointmentHandovers(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	business := "/stringers/" + f.shop.ID
	manage := business + "/manage/handover"
	settings := HandoverSettings{Method: "appointment", Location: "Club reception"}
	wantStatus(t, f.request(t, "PUT", manage, settings, f.other, nil), 403)
	wantStatus(t, f.request(t, "PUT", manage, settings, f.owner, nil), 200)
	start := time.Now().Add(2 * time.Hour).Truncate(15 * time.Minute)
	addSlot := func(stage string, startsAt time.Time) HandoverSlot {
		t.Helper()
		w := f.request(t, "POST", manage+"/slots", HandoverSlotInput{Stage: stage, StartsAt: startsAt}, f.owner, nil)
		wantStatus(t, w, 201)
		var slot HandoverSlot
		if err := json.Unmarshal(w.Body.Bytes(), &slot); err != nil {
			t.Fatal(err)
		}
		return slot
	}
	dropOff := addSlot("drop_off", start)
	collection := addSlot("collection", start.Add(time.Hour))
	wantStatus(t, f.request(t, "POST", manage+"/slots", HandoverSlotInput{Stage: "collection", StartsAt: start}, f.owner, nil), 409)
	options := f.request(t, "GET", business+"/handover", nil, Actor{}, nil)
	wantStatus(t, options, 200)
	var handover HandoverOptions
	if err := json.Unmarshal(options.Body.Bytes(), &handover); err != nil || len(handover.Slots) != 1 || handover.Slots[0].ID != dropOff.ID {
		t.Fatalf("public handover options: %+v, %v", handover, err)
	}

	q, err := f.store.CreateQuote(ctx, f.customer, f.shop.ID, f.booking)
	if err != nil {
		t.Fatal(err)
	}
	secondQuote, err := f.store.CreateQuote(ctx, f.other, f.shop.ID, f.booking)
	if err != nil {
		t.Fatal(err)
	}
	request := map[string]string{"quote_id": q.ID}
	key := map[string]string{"Idempotency-Key": "handovers-first-order"}
	wantStatus(t, f.request(t, "POST", "/orders", request, f.customer, key), 409)
	request["drop_off_slot_id"] = dropOff.ID
	response := f.request(t, "POST", "/orders", request, f.customer, key)
	wantStatus(t, response, 201)
	var o Order
	if err := json.Unmarshal(response.Body.Bytes(), &o); err != nil {
		t.Fatal(err)
	}
	wantStatus(t, f.request(t, "POST", "/orders", request, f.customer, key), 200)
	wantStatus(t, f.request(t, "POST", "/orders", map[string]string{"quote_id": secondQuote.ID, "drop_off_slot_id": dropOff.ID}, f.other,
		map[string]string{"Idempotency-Key": "handovers-second-order"}), 409)
	wantStatus(t, f.request(t, "DELETE", manage+"/slots/"+dropOff.ID, nil, f.owner, nil), 409)

	order := "/orders/" + o.ID + "/handover"
	input := CollectionSlotInput{SlotID: collection.ID}
	wantStatus(t, f.request(t, "GET", order, nil, f.other, nil), 404)
	wantStatus(t, f.request(t, "PUT", order+"/collection", input, f.customer, nil), 409)
	for _, status := range []string{"accepted", "received", "in_progress", "ready"} {
		if _, err := f.store.UpdateStatus(ctx, f.owner, o.ID, status); err != nil {
			t.Fatal(err)
		}
	}
	wantStatus(t, f.request(t, "PUT", order+"/collection", input, f.owner, nil), 403)
	wantStatus(t, f.request(t, "PUT", order+"/collection", input, f.customer, nil), 200)
	wantStatus(t, f.request(t, "PUT", order+"/collection", input, f.customer, nil), 200)
	details, err := f.store.orderHandovers(ctx, f.owner, o.ID)
	if err != nil || len(details.Handovers) != 2 || details.Handovers[1].Stage != "collection" ||
		details.Handovers[1].StartsAt == nil || !details.Handovers[1].StartsAt.Equal(collection.StartsAt) {
		t.Fatalf("saved handovers: %+v, %v", details, err)
	}
}

func TestIntegrationShopHandoverSnapshot(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	settings := HandoverSettings{Method: "shop", Location: "42 Main Street"}
	if _, err := f.store.saveHandoverSettings(ctx, f.owner, f.shop.ID, settings); err != nil {
		t.Fatal(err)
	}
	q, err := f.store.CreateQuote(ctx, f.customer, f.shop.ID, f.booking)
	if err != nil {
		t.Fatal(err)
	}
	order, _, err := f.store.CreateOrder(ctx, f.customer, q.ID, "handovers-shop-order")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.store.saveHandoverSettings(ctx, f.owner, f.shop.ID, HandoverSettings{Method: "appointment", Location: "Club desk"}); err != nil {
		t.Fatal(err)
	}
	details, err := f.store.orderHandovers(ctx, f.customer, order.ID)
	if err != nil || len(details.Handovers) != 2 {
		t.Fatalf("saved shop handovers: %+v, %v", details, err)
	}
	for _, handover := range details.Handovers {
		if handover.Method != "shop" || handover.Location != settings.Location || handover.StartsAt != nil {
			t.Fatalf("shop handover changed: %+v", handover)
		}
	}
}

func TestIntegrationAppointmentSlotIsExclusiveAndReleasedOnCancellation(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	s := f.store
	if _, err := s.AddLot(ctx, f.owner, f.shop.ID, f.variant.ID, "set", 1, 12000); err != nil {
		t.Fatal(err)
	}
	if _, err := s.saveHandoverSettings(ctx, f.owner, f.shop.ID, HandoverSettings{Method: "appointment", Location: "Club reception"}); err != nil {
		t.Fatal(err)
	}
	start := time.Now().Add(2 * time.Hour).Truncate(15 * time.Minute)
	slot, err := s.addHandoverSlot(ctx, f.owner, f.shop.ID, HandoverSlotInput{Stage: "drop_off", StartsAt: start})
	if err != nil {
		t.Fatal(err)
	}
	type bookingAttempt struct {
		customer Actor
		quoteID  string
		key      string
		order    Order
		err      error
	}
	results := make(chan bookingAttempt, 2)
	for i, customer := range []Actor{f.customer, f.other} {
		quote, err := s.CreateQuote(ctx, customer, f.shop.ID, f.booking)
		if err != nil {
			t.Fatal(err)
		}
		go func(attempt bookingAttempt) {
			attempt.order, _, attempt.err = s.createOrder(ctx, attempt.customer, attempt.quoteID, attempt.key, nil, slot.ID)
			results <- attempt
		}(bookingAttempt{customer: customer, quoteID: quote.ID, key: fmt.Sprintf("handover-concurrent-%d", i)})
	}
	winner, loser := <-results, <-results
	if winner.err != nil {
		winner, loser = loser, winner
	}
	if winner.err != nil {
		t.Fatal(winner.err)
	}
	wantProblem(t, loser.err, "handover_slot_unavailable")
	if _, err := s.UpdateStatus(ctx, winner.customer, winner.order.ID, "cancelled"); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.createOrder(ctx, loser.customer, loser.quoteID, loser.key, nil, slot.ID); err != nil {
		t.Fatalf("cancelled appointment was not released: %v", err)
	}
}
