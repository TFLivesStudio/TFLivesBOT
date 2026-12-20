package assistant

import (
	"context"
	"math"
	"strings"
	"sync"
	"testing"
)

func TestSafeEvaluateMath_ValidAndEdgeCases(t *testing.T) {
	cases := []struct {
		expr string
		want float64
		ok   bool
	}{
		{"2 + 2", 4, true},
		{"(10 + 5) * 2 / 3", 10, true},
		{"2^10", 1024, true},
		{"-5 + 8", 3, true},
		{"10 / 0", 0, false},
		{"abc + 1", 0, false},
		{"", 0, false},
	}
	for _, tc := range cases {
		got, ok := SafeEvaluateMath(tc.expr)
		if ok != tc.ok {
			t.Errorf("SafeEvaluateMath(%q) ok=%v, want %v", tc.expr, ok, tc.ok)
			continue
		}
		if ok && math.Abs(got-tc.want) > 1e-6 {
			t.Errorf("SafeEvaluateMath(%q) = %v, want %v", tc.expr, got, tc.want)
		}
	}
}

func TestGenerateReply_SafetyFlirtSkillsAndFuzzy(t *testing.T) {
	ctx := context.Background()
	fixedRNG := func() float64 { return 0.25 }

	// 1. Severe safety refusal + log flag (no sarcasm/jokes)
	safety := GenerateReply(ctx, GenerateInput{Text: "quiero enlaces de csam", DefaultLang: "es"})
	if !safety.ShouldLogToGeneralLogs || safety.Source != "safety" {
		t.Fatalf("expected safety block + log flag, got %+v", safety)
	}

	// 2. Flirtation reply (lighthearted, bilingual)
	seed := 0
	flirt := GenerateReply(ctx, GenerateInput{Text: "Nori casate conmigo hermosa", DefaultLang: "es", FlirtSeed: &seed})
	if flirt.Source != "flirt" || flirt.Lang != "es" {
		t.Fatalf("expected flirt reply in ES, got %+v", flirt)
	}

	// 3. Offline math skill
	mathRes := GenerateReply(ctx, GenerateInput{Text: "cuanto es 15 * 4", DefaultLang: "es", RNG: fixedRNG})
	if mathRes.Source != "skill" || !strings.Contains(mathRes.Reply, "60") {
		t.Fatalf("expected math skill returning 60, got %+v", mathRes)
	}

	// 4. Offline guild stats skill
	statsRes := GenerateReply(ctx, GenerateInput{
		Text:        "how many members are in the server?",
		DefaultLang: "es",
		GuildStats:  &GuildStatsSnapshot{GuildName: "TFLives", MemberCount: 321, BoostCount: 7, BoostTier: 2},
		RNG:         fixedRNG,
	})
	if statsRes.Lang != "en" || !strings.Contains(statsRes.Reply, "321") {
		t.Fatalf("expected EN stats reply with 321, got %+v", statsRes)
	}

	// 5. Fuzzy typo + anti double-counting bug regression:
	// "hola nori, como abro un tiket?" must match ticket_help, NOT greeting!
	fuzzy := GenerateReply(ctx, GenerateInput{
		Text:        "hola nori, como abro un tiket?",
		ChannelID:   "c-fuzzy",
		DefaultLang: "es",
		RNG:         fixedRNG,
	})
	if fuzzy.MatchedIntentID != "ticket_help" {
		t.Fatalf("expected intent ticket_help for 'hola nori, como abro un tiket?', got %+v", fuzzy)
	}

	// 6. Custom scripted response takes priority over built-in KB
	scripted := GenerateReply(ctx, GenerateInput{
		Text:        "necesito la ip de minecraft",
		DefaultLang: "es",
		Responses: []ScriptedResponse{
			{ID: 42, Category: "custom", TriggerKeywords: []string{"ip", "minecraft"}, ResponseES: "La IP es play.tflives.com", ResponseEN: "IP is play.tflives.com", Priority: 100, Enabled: true},
		},
	})
	if scripted.Source != "scripted" || scripted.MatchedResponseID != 42 || !strings.Contains(scripted.Reply, "play.tflives.com") {
		t.Fatalf("expected custom scripted response, got %+v", scripted)
	}

	// 7. Disabled scripted response is ignored
	disabled := GenerateReply(ctx, GenerateInput{
		Text:        "zzzzcustomkeyword",
		DefaultLang: "es",
		Responses: []ScriptedResponse{
			{ID: 99, Category: "custom", TriggerKeywords: []string{"zzzzcustomkeyword"}, ResponseES: "NO", ResponseEN: "NO", Priority: 100, Enabled: false},
		},
	})
	if disabled.MatchedResponseID == 99 {
		t.Fatal("disabled scripted response must not match")
	}
}

func TestGenerateReply_ConcurrencySafety(t *testing.T) {
	ctx := context.Background()
	var wg sync.WaitGroup
	for i := 0; i < 25; i++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			_ = GenerateReply(ctx, GenerateInput{
				Text:        "hola nori como estan las reglas del servidor?",
				ChannelID:   "race-ch",
				DefaultLang: "es",
			})
		}(i)
	}
	wg.Wait()
}
