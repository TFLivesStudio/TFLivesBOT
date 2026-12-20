package core

import "testing"

func TestDetectLanguage_ESAndEN(t *testing.T) {
	cases := []struct {
		name string
		text string
		def  string
		want string
	}{
		{"spanish plain", "Hola nori como puedo abrir un ticket de soporte hoy?", "en", "es"},
		{"spanish with english words", "Oye, me da un crash cuando abro el modpack en el server de minecraft", "en", "es"},
		{"english plain", "Hello, how can I open a support ticket for this server issue?", "es", "en"},
		{"english with spanish words", "Hey guys, I don't know why the servidor keeps crashing when I join", "es", "en"},
		{"spanish accents", "¿Dónde están las reglas del servidor?", "en", "es"},
		{"english contractions", "I'm having trouble and it doesn't work", "es", "en"},
		{"noise only fallback es", "https://modrinth.com <@123456> `code`", "es", "es"},
		{"noise only fallback en", "https://modrinth.com <@123456> `code`", "en", "en"},
		{"empty fallback", "   ", "en", "en"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := DetectLanguage(tc.text, tc.def)
			if got != tc.want {
				t.Errorf("DetectLanguage(%q, %q) = %q, want %q", tc.text, tc.def, got, tc.want)
			}
		})
	}
}

func TestStripAccents(t *testing.T) {
	got := StripAccents("¡Configuración Rápida en Español!")
	if got != "¡configuracion rapida en espanol!" {
		t.Fatalf("unexpected StripAccents output: %q", got)
	}
}
