package core

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var durationTokenRe = regexp.MustCompile(`(\d+)\s*([a-záéíóú]+)`)

var durationUnits = map[string]time.Duration{
	"s":        time.Second,
	"sec":      time.Second,
	"secs":     time.Second,
	"segundo":  time.Second,
	"segundos": time.Second,
	"m":        time.Minute,
	"min":      time.Minute,
	"mins":     time.Minute,
	"minuto":   time.Minute,
	"minutos":  time.Minute,
	"h":        time.Hour,
	"hr":       time.Hour,
	"hrs":      time.Hour,
	"hora":     time.Hour,
	"horas":    time.Hour,
	"d":        24 * time.Hour,
	"dia":      24 * time.Hour,
	"dias":     24 * time.Hour,
	"día":      24 * time.Hour,
	"días":     24 * time.Hour,
	"w":        7 * 24 * time.Hour,
	"sem":      7 * 24 * time.Hour,
	"semana":   7 * 24 * time.Hour,
	"semanas":  7 * 24 * time.Hour,
}

func ParseDuration(input string) (time.Duration, bool) {
	cleaned := strings.ToLower(strings.TrimSpace(input))
	if cleaned == "" {
		return 0, false
	}
	matches := durationTokenRe.FindAllStringSubmatch(cleaned, -1)
	if len(matches) == 0 {
		return 0, false
	}
	// Rechazar caracteres basura no coincidentes
	stripped := strings.TrimSpace(durationTokenRe.ReplaceAllString(cleaned, ""))
	if stripped != "" {
		return 0, false
	}
	var total time.Duration
	for _, m := range matches {
		n, err := strconv.Atoi(m[1])
		if err != nil || n <= 0 {
			return 0, false
		}
		unit, ok := durationUnits[m[2]]
		if !ok {
			return 0, false
		}
		total += time.Duration(n) * unit
	}
	if total <= 0 {
		return 0, false
	}
	return total, true
}

func FormatDuration(d time.Duration, lang string) string {
	_ = lang
	secs := int64(d.Seconds())
	if secs < 1 {
		secs = 1
	}
	days := secs / 86400
	hours := (secs % 86400) / 3600
	mins := (secs % 3600) / 60
	rem := secs % 60

	var parts []string
	if days > 0 {
		parts = append(parts, fmt.Sprintf("%dd", days))
	}
	if hours > 0 {
		parts = append(parts, fmt.Sprintf("%dh", hours))
	}
	if mins > 0 {
		parts = append(parts, fmt.Sprintf("%dm", mins))
	}
	if rem > 0 && len(parts) == 0 {
		parts = append(parts, fmt.Sprintf("%ds", rem))
	}
	return strings.Join(parts, " ")
}
