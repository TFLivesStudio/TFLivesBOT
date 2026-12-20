package automod

import (
	"fmt"
	"sync"
	"testing"
	"time"
)

func TestDomainWhitelist_ExactSubdomainAndSpoofRejection(t *testing.T) {
	wl := []string{"modrinth.com", "https://www.github.com/TFLivesStudio"}

	allowed := []string{
		"modrinth.com",
		"https://modrinth.com/mod/sodium",
		"https://cdn.modrinth.com/file.jar",
		"https://github.com/foo/bar",
		"https://docs.github.com",
	}
	for _, u := range allowed {
		if !IsDomainWhitelisted(u, wl) {
			t.Errorf("expected %q to be whitelisted", u)
		}
	}

	blocked := []string{
		"evil-modrinth.com",
		"modrinth.com.evil.xyz",
		"notgithub.com",
		"https://phishing.site/login",
		"",
	}
	for _, u := range blocked {
		if IsDomainWhitelisted(u, wl) {
			t.Errorf("expected %q to be blocked", u)
		}
	}
}

func TestEvaluateAutomod_RulesAndCompromisedDetection(t *testing.T) {
	cfg := DefaultConfig()
	cfg.BannedWords = []string{"tokengrabber", "estafa"}
	wl := []string{"modrinth.com"}
	tracker := NewSpamTracker(100)
	base := time.Now().UTC()

	// Whitelisted link passes cleanly
	res := EvaluateAutomod(EvalInput{GuildID: "g", UserID: "u1", ChannelID: "c1", Content: "Descarga https://modrinth.com/mod/fabric-api", Now: base}, cfg, wl, tracker)
	if res.Violated {
		t.Fatalf("whitelisted link should pass, got %+v", res.Violations)
	}

	// Discord invite blocked
	res = EvaluateAutomod(EvalInput{GuildID: "g", UserID: "u2", ChannelID: "c1", Content: "Únete a discord.gg/abc123", Now: base}, cfg, wl, tracker)
	if !res.Violated || res.Violations[0].Type != "invite" {
		t.Fatalf("expected invite violation, got %+v", res)
	}

	// Mass mentions blocked
	res = EvaluateAutomod(EvalInput{GuildID: "g", UserID: "u3", ChannelID: "c1", Content: "hola", MentionCount: 8, Now: base}, cfg, wl, tracker)
	if !res.Violated || res.Violations[0].Type != "mass_mention" {
		t.Fatalf("expected mass_mention violation, got %+v", res)
	}

	// Banned word (accent-insensitive) blocked
	res = EvaluateAutomod(EvalInput{GuildID: "g", UserID: "u4", ChannelID: "c1", Content: "Cuidado con esa éstafa", Now: base}, cfg, wl, tracker)
	if !res.Violated || res.Violations[0].Type != "banned_word" {
		t.Fatalf("expected banned_word violation, got %+v", res)
	}

	// Compromised multi-channel phishing spam
	var last Evaluation
	for i, ch := range []string{"c1", "c2", "c3"} {
		last = EvaluateAutomod(EvalInput{
			GuildID:   "g",
			UserID:    "hacked",
			ChannelID: ch,
			Content:   "FREE NITRO CLAIM NOW https://fake-nitro.xyz/claim",
			Now:       base.Add(time.Duration(i) * time.Second),
		}, cfg, wl, tracker)
	}
	if !last.SuspectedCompromised {
		t.Fatalf("expected SuspectedCompromised=true after link spam across 3 channels, got %+v", last)
	}

	// Same-channel rapid flood
	floodTracker := NewSpamTracker(50)
	for i := 0; i < 6; i++ {
		last = EvaluateAutomod(EvalInput{
			GuildID:   "g",
			UserID:    "flooder",
			ChannelID: "c1",
			Content:   fmt.Sprintf("msg %d", i),
			Now:       base.Add(time.Duration(i) * 200 * time.Millisecond),
		}, cfg, wl, floodTracker)
	}
	if !last.Violated {
		t.Fatal("expected flood violation")
	}
}

func TestSpamTracker_ConcurrencyAndBounds(t *testing.T) {
	st := NewSpamTracker(10)
	now := time.Now().UTC()
	var wg sync.WaitGroup
	for i := 0; i < 30; i++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			st.RecordAndInspect(fmt.Sprintf("g:u%d", id), trackedMsg{
				ts:                now,
				channelID:         "c1",
				normalizedContent: "hello world hello world",
				hasLink:           false,
			}, 5*time.Second, 30*time.Second)
		}(i)
	}
	wg.Wait()
	if len(st.records) > 10 {
		t.Fatalf("expected tracker bounded to 10 users, got %d", len(st.records))
	}
}
