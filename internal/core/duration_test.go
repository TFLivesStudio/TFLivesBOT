package core

import (
	"testing"
	"time"
)

func TestParseDuration_ValidAndInvalid(t *testing.T) {
	valid := []struct {
		in   string
		want time.Duration
	}{
		{"30s", 30 * time.Second},
		{"15m", 15 * time.Minute},
		{"2h", 2 * time.Hour},
		{"1d 12h", 36 * time.Hour},
		{"2 horas 30 minutos", 2*time.Hour + 30*time.Minute},
		{"1 semana", 7 * 24 * time.Hour},
	}
	for _, tc := range valid {
		got, ok := ParseDuration(tc.in)
		if !ok || got != tc.want {
			t.Errorf("ParseDuration(%q) = (%v, %v), want (%v, true)", tc.in, got, ok, tc.want)
		}
	}

	invalid := []string{"", "   ", "0m", "10x", "5m garbage", "abc", "-1h"}
	for _, in := range invalid {
		if got, ok := ParseDuration(in); ok {
			t.Errorf("ParseDuration(%q) should fail, got %v", in, got)
		}
	}
}

func TestFormatDuration(t *testing.T) {
	if got := FormatDuration(2*24*time.Hour+3*time.Hour+5*time.Minute, "es"); got != "2d 3h 5m" {
		t.Fatalf("got %q, want %q", got, "2d 3h 5m")
	}
	if got := FormatDuration(45*time.Second, "en"); got != "45s" {
		t.Fatalf("got %q, want %q", got, "45s")
	}
}
