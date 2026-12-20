package moderation

import (
	"fmt"
	"strings"
	"time"
)

type Action string

const (
	ActionWarn    Action = "warn"
	ActionTimeout Action = "timeout"
	ActionPurge   Action = "purge"
	ActionKick    Action = "kick"
	ActionBan     Action = "ban"
	ActionSoftban Action = "softban"
	ActionAutomod Action = "automod"
)

var SevereActions = map[Action]bool{
	ActionKick:    true,
	ActionBan:     true,
	ActionSoftban: true,
}

type EscalationRule struct {
	Warns   int           `json:"warns"`
	Timeout time.Duration `json:"timeoutMs"`
}

var DefaultEscalationRules = []EscalationRule{
	{Warns: 3, Timeout: time.Hour},
	{Warns: 5, Timeout: 24 * time.Hour},
}

type ValidationResult struct {
	Allowed bool
	ErrorES string
	ErrorEN string
}

func ValidateSevereSanction(action Action, compromised bool, reason string) ValidationResult {
	trimmed := strings.TrimSpace(reason)
	if trimmed == "" {
		return ValidationResult{
			Allowed: false,
			ErrorES: "Todas las sanciones requieren un motivo obligatorio.",
			ErrorEN: "All sanctions require a mandatory reason.",
		}
	}
	if SevereActions[action] && !compromised {
		return ValidationResult{
			Allowed: false,
			ErrorES: fmt.Sprintf("Acción denegada: por política de TFLives, Nori **solo** puede ejecutar `%s` en casos de **cuenta comprometida** (hackeada enviando spam/phishing). Para otras infracciones usa `/warn` o `/timeout`.", action),
			ErrorEN: fmt.Sprintf("Action denied: by TFLives policy, Nori may **only** execute `%s` for a **compromised account** (hacked account sending spam/phishing). For other infractions, use `/warn` or `/timeout`.", action),
		}
	}
	return ValidationResult{Allowed: true}
}

func EvaluateWarnEscalation(activeWarnCount int, rules []EscalationRule) *EscalationRule {
	if activeWarnCount <= 0 || len(rules) == 0 {
		return nil
	}
	var matched *EscalationRule
	for i := range rules {
		r := rules[i]
		if r.Warns > 0 && r.Timeout > 0 && activeWarnCount == r.Warns {
			copyR := r
			matched = &copyR
		}
	}
	return matched
}
