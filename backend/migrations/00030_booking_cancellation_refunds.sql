-- +goose Up
CREATE TABLE booking_cancellation_refunds (
    order_id UUID PRIMARY KEY REFERENCES orders(id),
    account_id TEXT NOT NULL,
    live BOOLEAN NOT NULL,
    payment_intent TEXT NOT NULL UNIQUE,
    refund_id TEXT UNIQUE,
    state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'refunded', 'review')),
    requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX booking_cancellation_refunds_pending ON booking_cancellation_refunds(next_attempt_at) WHERE state='pending';

-- +goose Down
-- +goose StatementBegin
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM booking_cancellation_refunds) THEN
        RAISE EXCEPTION 'Cancellation refund history exists; retain the migration and roll forward';
    END IF;
END $$;
-- +goose StatementEnd
DROP TABLE booking_cancellation_refunds;
