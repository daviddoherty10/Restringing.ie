package marketplace

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type HandoverSettings struct {
	Method   string `json:"method"`
	Location string `json:"location"`
}

type HandoverSlot struct {
	ID       string    `json:"id"`
	Stage    string    `json:"stage"`
	StartsAt time.Time `json:"starts_at"`
	Location string    `json:"location"`
	Booked   bool      `json:"booked"`
}

type HandoverOptions struct {
	HandoverSettings
	Slots []HandoverSlot `json:"slots"`
}

type OrderHandover struct {
	HandoverSettings
	Stage    string     `json:"stage"`
	StartsAt *time.Time `json:"starts_at"`
}

type OrderHandovers struct {
	Handovers       []OrderHandover `json:"handovers"`
	CollectionSlots []HandoverSlot  `json:"collection_slots"`
}

type HandoverResult struct {
	OK bool `json:"ok"`
}

type CollectionSlotInput struct {
	SlotID string `json:"slot_id"`
}

type HandoverSlotInput struct {
	Stage    string    `json:"stage"`
	StartsAt time.Time `json:"starts_at"`
}

const bookedSlot = `EXISTS (SELECT 1 FROM order_handovers h JOIN orders o ON o.id=h.order_id WHERE h.slot_id=s.id AND o.status<>'cancelled')`

func readHandoverSettings(ctx context.Context, db DB, id string) (HandoverSettings, error) {
	var v HandoverSettings
	err := db.QueryRow(ctx, `SELECT method,location FROM stringer_handover_settings WHERE stringer_id=$1`, id).Scan(&v.Method, &v.Location)
	if errors.Is(err, pgx.ErrNoRows) {
		return HandoverSettings{Method: "arranged"}, nil
	}
	return v, err
}

func handoverSlots(ctx context.Context, db DB, id, stage string, manage bool) ([]HandoverSlot, error) {
	// Give customers changing to online payment enough time to finish checkout.
	rows, err := db.Query(ctx, `SELECT s.id::text,stage,starts_at,location,`+bookedSlot+`
		FROM handover_slots s WHERE stringer_id=$1 AND NOT withdrawn AND ($2='' OR stage=$2)
		AND starts_at > now() + CASE WHEN NOT $3 AND stage='drop_off' THEN interval '1 hour' ELSE interval '0' END
		AND ($3 OR NOT `+bookedSlot+`) ORDER BY starts_at LIMIT 200`, id, stage, manage)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (HandoverSlot, error) {
		var slot HandoverSlot
		err := row.Scan(&slot.ID, &slot.Stage, &slot.StartsAt, &slot.Location, &slot.Booked)
		return slot, err
	})
}

func (s *Store) handoverOptions(ctx context.Context, id string, manage bool) (HandoverOptions, error) {
	v, err := readHandoverSettings(ctx, s.Pool, id)
	out := HandoverOptions{HandoverSettings: v, Slots: []HandoverSlot{}}
	if err != nil || (!manage && v.Method != "appointment") {
		return out, err
	}
	stage := "drop_off"
	if manage {
		stage = ""
	}
	out.Slots, err = handoverSlots(ctx, s.Pool, id, stage, manage)
	return out, err
}

func (s *Store) saveHandoverSettings(ctx context.Context, a Actor, id string, v HandoverSettings) (HandoverSettings, error) {
	v.Location = strings.TrimSpace(v.Location)
	if !oneOf(v.Method, "shop", "appointment") || v.Location == "" || !validText(v.Location, 500) {
		return v, invalid(map[string]string{"location": "Choose a handover method and enter a location with up to 500 characters."})
	}
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return v, err
	}
	defer tx.Rollback(ctx)
	if _, err := lockStringer(ctx, tx, id); err != nil {
		return v, err
	}
	if err := authorize(ctx, tx, a, id, true); err != nil {
		return v, err
	}
	_, err = tx.Exec(ctx, `INSERT INTO stringer_handover_settings(stringer_id,method,location) VALUES($1,$2,$3)
		ON CONFLICT (stringer_id) DO UPDATE SET method=EXCLUDED.method,location=EXCLUDED.location`, id, v.Method, v.Location)
	if err != nil {
		return v, err
	}
	return v, tx.Commit(ctx)
}

func (s *Store) addHandoverSlot(ctx context.Context, a Actor, id string, in HandoverSlotInput) (HandoverSlot, error) {
	slot := HandoverSlot{Stage: in.Stage, StartsAt: in.StartsAt}
	now := time.Now()
	if !oneOf(in.Stage, "drop_off", "collection") || !in.StartsAt.After(now) ||
		in.StartsAt.After(now.AddDate(0, 0, 90)) || in.StartsAt.Unix()%900 != 0 || in.StartsAt.Nanosecond() != 0 {
		return slot, invalid(map[string]string{"starts_at": "Offer a time on a quarter hour within the next 90 days."})
	}
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return slot, err
	}
	defer tx.Rollback(ctx)
	if _, err := lockStringer(ctx, tx, id); err != nil {
		return slot, err
	}
	if err := authorize(ctx, tx, a, id, true); err != nil {
		return slot, err
	}
	settings, err := readHandoverSettings(ctx, tx, id)
	if err != nil {
		return slot, err
	}
	if settings.Method != "appointment" && !(settings.Method == "shop" && in.Stage == "collection") {
		return slot, problem(409, "handover_not_configured", "Set an appointment location in the business profile first.")
	}
	slot.Location = settings.Location
	err = tx.QueryRow(ctx, `INSERT INTO handover_slots(stringer_id,stage,starts_at,location) VALUES($1,$2,$3,$4) RETURNING id::text`,
		id, slot.Stage, slot.StartsAt, slot.Location).Scan(&slot.ID)
	if err != nil {
		return slot, err
	}
	return slot, tx.Commit(ctx)
}

func (s *Store) withdrawHandoverSlot(ctx context.Context, a Actor, id, slotID string) (HandoverResult, error) {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return HandoverResult{}, err
	}
	defer tx.Rollback(ctx)
	if err := authorize(ctx, tx, a, id, true); err != nil {
		return HandoverResult{}, err
	}
	var withdrawn bool
	err = tx.QueryRow(ctx, `SELECT withdrawn FROM handover_slots WHERE id=$1 AND stringer_id=$2 FOR UPDATE`, slotID, id).Scan(&withdrawn)
	if err != nil {
		return HandoverResult{}, missing(err)
	}
	var booked bool
	if err := tx.QueryRow(ctx, `SELECT `+bookedSlot+` FROM handover_slots s WHERE id=$1`, slotID).Scan(&booked); err != nil {
		return HandoverResult{}, err
	}
	if booked {
		return HandoverResult{}, problem(409, "handover_slot_booked", "This appointment is booked. Contact the customer to arrange a change.")
	}
	if _, err := tx.Exec(ctx, `UPDATE handover_slots SET withdrawn=true WHERE id=$1`, slotID); err != nil {
		return HandoverResult{}, err
	}
	return HandoverResult{OK: true}, tx.Commit(ctx)
}

func reserveHandover(ctx context.Context, tx pgx.Tx, o Order, stage, slotID string) error {
	slotUnavailable := problem(409, "handover_slot_unavailable", "That appointment is no longer available. Choose another time.")
	var starts time.Time
	var location string
	err := tx.QueryRow(ctx, `SELECT starts_at,location FROM handover_slots
		WHERE id=$1 AND stringer_id=$2 AND stage=$3 AND NOT withdrawn
		AND starts_at > now() + CASE WHEN $3='drop_off' THEN interval '1 hour' ELSE interval '0' END FOR UPDATE`, slotID, o.StringerID, stage).Scan(&starts, &location)
	if errors.Is(err, pgx.ErrNoRows) {
		return slotUnavailable
	}
	if err != nil {
		return err
	}
	// Check occupancy in a fresh statement after acquiring the slot lock.
	var booked bool
	if err := tx.QueryRow(ctx, `SELECT `+bookedSlot+` FROM handover_slots s WHERE id=$1`, slotID).Scan(&booked); err != nil {
		return err
	}
	if booked {
		return slotUnavailable
	}
	_, err = tx.Exec(ctx, `INSERT INTO order_handovers(order_id,stage,method,location,slot_id,starts_at)
		VALUES($1,$2,'appointment',$3,$4,$5)`, o.ID, stage, location, slotID, starts)
	return err
}

func recordDropOff(ctx context.Context, tx pgx.Tx, o Order, slotID string) error {
	config, err := readHandoverSettings(ctx, tx, o.StringerID)
	if err != nil {
		return err
	}
	if config.Method == "appointment" {
		if slotID == "" {
			return problem(409, "handover_slot_required", "Choose a drop-off appointment before booking.")
		}
		return reserveHandover(ctx, tx, o, "drop_off", slotID)
	}
	if slotID != "" {
		return problem(409, "handover_changed", "This business changed its handover method. Review the current arrangements.")
	}
	if config.Method == "shop" {
		_, err = tx.Exec(ctx, `INSERT INTO order_handovers(order_id,stage,method,location) VALUES
			($1,'drop_off','shop',$2),($1,'collection','shop',$2)`, o.ID, config.Location)
	}
	return err
}

func (s *Store) orderHandovers(ctx context.Context, a Actor, id string) (OrderHandovers, error) {
	out := OrderHandovers{Handovers: []OrderHandover{}, CollectionSlots: []HandoverSlot{}}
	o, err := s.GetOrder(ctx, a, id)
	if err != nil {
		return out, err
	}
	rows, err := s.Pool.Query(ctx, `SELECT stage,method,location,starts_at FROM order_handovers WHERE order_id=$1 ORDER BY stage DESC`, id)
	if err != nil {
		return out, err
	}
	out.Handovers, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (OrderHandover, error) {
		var h OrderHandover
		err := row.Scan(&h.Stage, &h.Method, &h.Location, &h.StartsAt)
		return h, err
	})
	if err == nil && a.ID == o.CustomerID && o.Status == "ready" && len(out.Handovers) == 1 && out.Handovers[0].Method == "appointment" {
		out.CollectionSlots, err = handoverSlots(ctx, s.Pool, o.StringerID, "collection", false)
	}
	return out, err
}

func (s *Store) selectCollection(ctx context.Context, a Actor, id, slotID string) error {
	slotID = strings.ToLower(slotID)
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	o, err := lockAccessibleOrder(ctx, tx, a, id)
	if err != nil {
		return err
	}
	if a.ID != o.CustomerID {
		return problem(403, "forbidden", "Only the customer can choose a collection appointment.")
	}
	var method, current string
	err = tx.QueryRow(ctx, `SELECT COALESCE(max(method) FILTER (WHERE stage='drop_off'),''),COALESCE(max(slot_id::text) FILTER (WHERE stage='collection'),'')
		FROM order_handovers WHERE order_id=$1`, id).Scan(&method, &current)
	if err != nil {
		return err
	}
	if current == slotID {
		return tx.Commit(ctx)
	}
	if o.Status != "ready" || method != "appointment" || current != "" {
		return problem(409, "collection_slot_closed", "Collection appointments can be chosen once the racket is ready. Contact your stringer to change a booked appointment.")
	}
	if err := reserveHandover(ctx, tx, o, "collection", slotID); err != nil {
		return err
	}
	if err := notifyOrder(ctx, tx, o, a.ID, "collection-appointment:"+id, "tracking", "Collection appointment booked"); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
