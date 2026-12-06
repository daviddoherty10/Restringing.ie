package main

import (
	"bytes"
	"strings"
	"testing"
)

func TestPreviewCLIValidatesBeforeConnecting(t *testing.T) {
	var out, errOut bytes.Buffer
	t.Setenv("DATABASE_URL", "postgres://production.example/production")
	if err := run([]string{"validate"}, &out, &errOut); err != nil {
		t.Fatal("normal DATABASE_URL should not affect preview command", err)
	}
	if !strings.Contains(out.String(), "accepted") {
		t.Fatal("missing validation output")
	}
	for _, args := range [][]string{nil, {"unknown"}, {"seed", "-database-url", "postgres://localhost/restringing"}, {"session", "-database-url", "postgres://remote.example/restringing_preview"}, {"seed", "unexpected"}} {
		if err := run(args, &out, &errOut); err == nil {
			t.Fatalf("invalid args accepted: %v", args)
		}
	}
}

func TestConfirmationEmailCLIRequiresAnOrderAndLocalDatabase(t *testing.T) {
	for _, tt := range []struct {
		args []string
		want string
	}{
		{[]string{"confirmation-email"}, "-order with a booking UUID"},
		{[]string{"confirmation-email", "-order", "not-a-uuid"}, "-order with a booking UUID"},
		{[]string{"confirmation-email", "-order", "90000000-0000-4000-8000-000000040004", "-database-url", "postgres://remote.example/restringing_preview"}, "loopback"},
	} {
		var out, errOut bytes.Buffer
		if err := run(tt.args, &out, &errOut); err == nil || !strings.Contains(err.Error(), tt.want) || out.Len() != 0 {
			t.Fatalf("run(%v): got %v and %q, want %q and empty output", tt.args, err, out.String(), tt.want)
		}
	}
}
