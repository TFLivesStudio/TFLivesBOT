package levels

import (
	"fmt"
	"testing"
	"time"
)

func TestLevelCurveAndProgressBar(t *testing.T) {
	if GetLevelFromXP(0) != 0 {
		t.Fatal("0 XP should be level 0")
	}
	xp10 := XPRequiredForLevel(10)
	if GetLevelFromXP(xp10) != 10 {
		t.Fatalf("XP %d should be level 10, got %d", xp10, GetLevelFromXP(xp10))
	}
	prog := GetLevelProgress(xp10 + 50)
	if prog.Level != 10 || prog.XPIntoLevel != 50 || prog.ProgressRatio <= 0 || prog.ProgressRatio >= 1 {
		t.Fatalf("unexpected progress: %+v", prog)
	}
	bar := RenderProgressBar(0.5, 10)
	if len([]rune(bar)) != 10 {
		t.Fatalf("expected 10 rune progress bar, got %q", bar)
	}
}

func TestMilestoneRetention(t *testing.T) {
	ms := []Milestone{{Level: 10, RoleID: "r10"}, {Level: 30, RoleID: "r30"}, {Level: 50, RoleID: "r50"}}
	if got := GetEligibleMilestoneRole(9, ms); got != nil {
		t.Fatalf("level 9 should have no milestone, got %+v", got)
	}
	for _, lvl := range []int{10, 12, 18, 29} {
		got := GetEligibleMilestoneRole(lvl, ms)
		if got == nil || got.RoleID != "r10" {
			t.Fatalf("level %d should retain milestone r10, got %+v", lvl, got)
		}
	}
	if got := GetEligibleMilestoneRole(35, ms); got == nil || got.RoleID != "r30" {
		t.Fatalf("level 35 should retain milestone r30, got %+v", got)
	}
}

func TestSortLeaderboardTop10_DeterministicNoDuplicates(t *testing.T) {
	base := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	entries := []LeaderboardEntry{
		{UserID: "u_late", XP: 5000, Level: 9, ReachedXPAt: base.Add(10 * time.Minute)},
		{UserID: "u_early_b", XP: 5000, Level: 9, ReachedXPAt: base},
		{UserID: "u_early_a", XP: 5000, Level: 9, ReachedXPAt: base},
	}
	for i := 0; i < 15; i++ {
		entries = append(entries, LeaderboardEntry{
			UserID:      fmt.Sprintf("u%02d", i),
			XP:          100 * i,
			Level:       i,
			ReachedXPAt: base.Add(time.Duration(i) * time.Hour),
		})
	}
	top := SortLeaderboardTop10(entries)
	if len(top) != 10 {
		t.Fatalf("expected strictly 10 entries, got %d", len(top))
	}
	for i, r := range top {
		if r.Rank != i+1 {
			t.Fatalf("rank mismatch at %d: got %d", i, r.Rank)
		}
	}
	// Deterministic tie-break: same XP -> earliest timestamp -> lowest UserID
	if top[0].UserID != "u_early_a" || top[1].UserID != "u_early_b" || top[2].UserID != "u_late" {
		t.Fatalf("tie-break failed: got %s, %s, %s", top[0].UserID, top[1].UserID, top[2].UserID)
	}
}
