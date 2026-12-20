package levels

import (
	"math"
	"sort"
	"strings"
	"time"
)

type LevelProgress struct {
	Level          int     `json:"level"`
	TotalXP        int     `json:"totalXp"`
	CurrentLevelXP int     `json:"currentLevelXp"`
	NextLevelXP    int     `json:"nextLevelXp"`
	XPIntoLevel    int     `json:"xpIntoLevel"`
	XPNeeded       int     `json:"xpNeeded"`
	ProgressRatio  float64 `json:"progressRatio"`
}

type LeaderboardEntry struct {
	UserID      string    `json:"userId"`
	XP          int       `json:"xp"`
	Level       int       `json:"level"`
	ReachedXPAt time.Time `json:"reachedXpAt"`
}

type RankedEntry struct {
	Rank        int       `json:"rank"`
	UserID      string    `json:"userId"`
	Username    string    `json:"username,omitempty"`
	XP          int       `json:"xp"`
	Level       int       `json:"level"`
	ReachedXPAt time.Time `json:"reachedXpAt"`
}

type Milestone struct {
	Level  int
	RoleID string
}

func XPRequiredForLevel(level int) int {
	if level <= 0 {
		return 0
	}
	return 50*level*level + 50*level
}

func GetLevelFromXP(totalXP int) int {
	if totalXP < 0 {
		totalXP = 0
	}
	lvl := 0
	for XPRequiredForLevel(lvl+1) <= totalXP {
		lvl++
	}
	return lvl
}

func GetLevelProgress(totalXP int) LevelProgress {
	if totalXP < 0 {
		totalXP = 0
	}
	lvl := GetLevelFromXP(totalXP)
	cur := XPRequiredForLevel(lvl)
	next := XPRequiredForLevel(lvl + 1)
	into := totalXP - cur
	need := next - cur
	ratio := 1.0
	if need > 0 {
		ratio = math.Min(1, math.Max(0, float64(into)/float64(need)))
	}
	return LevelProgress{
		Level:          lvl,
		TotalXP:        totalXP,
		CurrentLevelXP: cur,
		NextLevelXP:    next,
		XPIntoLevel:    into,
		XPNeeded:       need,
		ProgressRatio:  ratio,
	}
}

func RenderProgressBar(ratio float64, length int) string {
	if length <= 0 {
		length = 12
	}
	if ratio < 0 {
		ratio = 0
	}
	if ratio > 1 {
		ratio = 1
	}
	filled := int(math.Round(ratio * float64(length)))
	if filled > length {
		filled = length
	}
	return strings.Repeat("█", filled) + strings.Repeat("░", length-filled)
}

func SortLeaderboardTop10(entries []LeaderboardEntry) []RankedEntry {
	cp := append([]LeaderboardEntry(nil), entries...)
	sort.SliceStable(cp, func(i, j int) bool {
		if cp[i].XP != cp[j].XP {
			return cp[i].XP > cp[j].XP
		}
		if !cp[i].ReachedXPAt.Equal(cp[j].ReachedXPAt) {
			return cp[i].ReachedXPAt.Before(cp[j].ReachedXPAt)
		}
		return cp[i].UserID < cp[j].UserID
	})
	limit := len(cp)
	if limit > 10 {
		limit = 10
	}
	out := make([]RankedEntry, 0, limit)
	for i := 0; i < limit; i++ {
		out = append(out, RankedEntry{
			Rank:        i + 1,
			UserID:      cp[i].UserID,
			XP:          cp[i].XP,
			Level:       cp[i].Level,
			ReachedXPAt: cp[i].ReachedXPAt,
		})
	}
	return out
}

func GetEligibleMilestoneRole(level int, milestones []Milestone) *Milestone {
	var best *Milestone
	for i := range milestones {
		m := milestones[i]
		if m.Level <= level && m.RoleID != "" {
			if best == nil || m.Level > best.Level {
				copyM := m
				best = &copyM
			}
		}
	}
	return best
}
