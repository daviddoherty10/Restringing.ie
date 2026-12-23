-- +goose Up
CREATE TABLE stringer_handover_settings (
    stringer_id uuid PRIMARY KEY REFERENCES stringers(id),
    method text NOT NULL CHECK (method IN ('shop', 'appointment')),
    location text NOT NULL CHECK (length(location) BETWEEN 1 AND 500)
);

CREATE TABLE handover_slots (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    stringer_id uuid NOT NULL REFERENCES stringers(id),
    stage text NOT NULL CHECK (stage IN ('drop_off', 'collection')),
    starts_at timestamptz NOT NULL,
    location text NOT NULL,
    withdrawn boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX handover_slots_available_time ON handover_slots (stringer_id, starts_at) WHERE NOT withdrawn;

CREATE TABLE order_handovers (
    order_id uuid NOT NULL REFERENCES orders(id),
    stage text NOT NULL CHECK (stage IN ('drop_off', 'collection')),
    method text NOT NULL CHECK (method IN ('shop', 'appointment')),
    location text NOT NULL,
    slot_id uuid REFERENCES handover_slots(id),
    starts_at timestamptz,
    PRIMARY KEY (order_id, stage),
    CHECK ((method = 'appointment') = (slot_id IS NOT NULL AND starts_at IS NOT NULL))
);
CREATE INDEX order_handovers_slot ON order_handovers (slot_id) WHERE slot_id IS NOT NULL;

-- +goose Down
DROP TABLE order_handovers;
DROP TABLE handover_slots;
DROP TABLE stringer_handover_settings;
