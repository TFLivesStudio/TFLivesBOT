package rules

import (
	"strings"
	"testing"

	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
)

func TestRulesModule_AlwaysActiveAndChunking(t *testing.T) {
	def := Definition()
	if !def.AlwaysActive || !def.DefaultEnabled || def.Key != config.ModuleRules {
		t.Fatalf("unexpected rules module definition: %+v", def)
	}

	// Build markdown larger than chunk size respecting ## headings
	longMD := "## 1. Uno\n" + strings.Repeat("- Regla de prueba\n", 100) + "\n## 2. Dos\n" + strings.Repeat("- Otra regla\n", 100)
	chunks := SplitMarkdownForEmbeds(longMD, 500)
	if len(chunks) < 2 {
		t.Fatalf("expected multiple chunks, got %d", len(chunks))
	}
	for i, ch := range chunks {
		if len(ch) > 500 {
			t.Errorf("chunk %d exceeded maxChunk: %d > 500", i, len(ch))
		}
	}

	embeds := BuildRulesEmbeds(config.DefaultRulesTitle, config.DefaultRulesMarkdown)
	if len(embeds) == 0 {
		t.Fatal("expected at least 1 embed for default TFLives rules")
	}
	if embeds[0].Title != config.DefaultRulesTitle {
		t.Fatalf("unexpected title: %q", embeds[0].Title)
	}
	for i, e := range embeds {
		if e.Color != config.NoriColor {
			t.Errorf("embed %d color=%x, want %x", i, e.Color, config.NoriColor)
		}
	}
}
