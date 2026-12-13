-- +goose Up
ALTER TABLE order_status_events ALTER COLUMN actor_id DROP NOT NULL;
ALTER TABLE inventory_movements ALTER COLUMN actor_id DROP NOT NULL;
ALTER TABLE grip_inventory_movements ALTER COLUMN actor_id DROP NOT NULL;

-- +goose Down
-- Keep automatic cancellations attributable to the system.
ALTER TABLE grip_inventory_movements ALTER COLUMN actor_id SET NOT NULL;
ALTER TABLE inventory_movements ALTER COLUMN actor_id SET NOT NULL;
ALTER TABLE order_status_events ALTER COLUMN actor_id SET NOT NULL;
