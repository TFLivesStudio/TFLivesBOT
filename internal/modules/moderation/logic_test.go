package moderation

import (
	"testing"
	"time"
)

func TestValidateSevereSanction(t *testing.T) {
	// Empty reason always rejected
	if res := ValidateSevereSanction(ActionWarn, false, "   "); res.Allowed {
		t.Fatal("warn without reason must be rejected")
	}

	// Severe actions forbidden when compromised == false
	for _, act := range []Action{ActionKick, ActionBan, ActionSoftban} {
		if res := ValidateSevereSanction(act, false, "Insultó en el chat"); res.Allowed {
			t.Errorf("%s without compromised=true must be rejected", act)
		}
		if res := ValidateSevereSanction(act, true, "Spam masivo phishing"); !res.Allowed {
			t.Errorf("%s with compromised=true and reason must be allowed", act)
		}
	}

	// Non-severe actions allowed with reason even when not compromised
	for _, act := range []Action{ActionWarn, ActionTimeout, ActionPurge} {
		if res := ValidateSevereSanction(act, false, "Flood en general"); !res.Allowed {
			t.Errorf("%s with reason must be allowed", act)
		}
	}
}

func TestEvaluateWarnEscalation(t *testing.T) {
	if got := EvaluateWarnEscalation(2, DefaultEscalationRules); got != nil {
		t.Fatalf("expected nil at 2 warns, got %+v", got)
	}
	if got := EvaluateWarnEscalation(3, DefaultEscalationRules); got == nil || got.Timeout != time.Hour {
		t.Fatalf("expected 1h timeout at 3 warns, got %+v", got)
	}
	if got := EvaluateWarnEscalation(5, DefaultEscalationRules); got == nil || got.Timeout != 24*time.Hour {
		t.Fatalf("expected 24h timeout at 5 warns, got %+v", got)
	}
	if got := EvaluateWarnEscalation(0, DefaultEscalationRules); got != nil {
		t.Fatalf("expected nil at 0 warns, got %+v", got)
	}
}
