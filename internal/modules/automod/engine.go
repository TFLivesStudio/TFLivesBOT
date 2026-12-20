package automod

import (
	"fmt"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
)

type Config struct {
	BlockInvites                bool
	BlockLinks                  bool
	SpamMaxMessages             int
	SpamWindow                  time.Duration
	CompromisedChannelsThreshold int
	CompromisedWindow           time.Duration
	MaxMentions                 int
	BannedWords                 []string
	CompromisedAction           string // timeout | softban | none
}

func DefaultConfig() Config {
	return Config{
		BlockInvites:                 true,
		BlockLinks:                   true,
		SpamMaxMessages:              5,
		SpamWindow:                   5 * time.Second,
		CompromisedChannelsThreshold: 3,
		CompromisedWindow:            30 * time.Second,
		MaxMentions:                  5,
		BannedWords:                  []string{},
		CompromisedAction:            "timeout",
	}
}

type Violation struct {
	Type   string `json:"type"`
	Detail string `json:"detail"`
}

type Evaluation struct {
	Violated             bool
	Violations           []Violation
	SuspectedCompromised bool
}

type trackedMsg struct {
	ts                time.Time
	channelID         string
	normalizedContent string
	hasLink           bool
}

type SpamTracker struct {
	mu       sync.Mutex
	maxUsers int
	order    []string
	records  map[string][]trackedMsg
}

func NewSpamTracker(maxUsers int) *SpamTracker {
	if maxUsers <= 0 {
		maxUsers = 500
	}
	return &SpamTracker{
		maxUsers: maxUsers,
		records:  make(map[string][]trackedMsg),
	}
}

func (st *SpamTracker) RecordAndInspect(key string, msg trackedMsg, spamWin, compWin time.Duration) (recentCount, distinctChannels int) {
	st.mu.Lock()
	defer st.mu.Unlock()

	if _, exists := st.records[key]; !exists {
		if len(st.records) >= st.maxUsers && len(st.order) > 0 {
			oldest := st.order[0]
			st.order = st.order[1:]
			delete(st.records, oldest)
		}
		st.order = append(st.order, key)
	}

	keep := spamWin
	if compWin > keep {
		keep = compWin
	}
	var kept []trackedMsg
	for _, entry := range st.records[key] {
		if msg.ts.Sub(entry.ts) <= keep {
			kept = append(kept, entry)
		}
	}
	kept = append(kept, msg)
	st.records[key] = kept

	channels := make(map[string]bool)
	for _, entry := range kept {
		if msg.ts.Sub(entry.ts) <= spamWin {
			recentCount++
		}
		if msg.ts.Sub(entry.ts) <= compWin {
			if entry.hasLink || (len(msg.normalizedContent) >= 12 && entry.normalizedContent == msg.normalizedContent) {
				channels[entry.channelID] = true
			}
		}
	}
	return recentCount, len(channels)
}

var (
	inviteRe = regexp.MustCompile(`(?i)(?:https?://)?(?:www\.)?(?:discord\.(?:gg|io|me|li)|discordapp\.com/invite|discord\.com/invite)/[\w-]+`)
	urlRe    = regexp.MustCompile(`(?i)https?://[^\s<>()]+`)
	spaceRe  = regexp.MustCompile(`\s+`)
)

func NormalizeDomain(raw string) string {
	s := strings.ToLower(strings.TrimSpace(raw))
	s = strings.TrimPrefix(s, "https://")
	s = strings.TrimPrefix(s, "http://")
	if idx := strings.IndexAny(s, "/?#"); idx != -1 {
		s = s[:idx]
	}
	if idx := strings.IndexByte(s, ':'); idx != -1 {
		s = s[:idx]
	}
	s = strings.TrimPrefix(s, "www.")
	s = strings.TrimRight(s, ".")
	return s
}

func IsDomainWhitelisted(hostOrURL string, whitelist []string) bool {
	host := NormalizeDomain(hostOrURL)
	if host == "" {
		return false
	}
	for _, entry := range whitelist {
		allowed := NormalizeDomain(entry)
		if allowed == "" {
			continue
		}
		if host == allowed || strings.HasSuffix(host, "."+allowed) {
			return true
		}
	}
	return false
}

func ExtractURLs(content string) []string {
	matches := urlRe.FindAllString(content, -1)
	out := make([]string, 0, len(matches))
	for _, m := range matches {
		out = append(out, strings.TrimRight(m, ".,;!?)"))
	}
	return out
}

func ContainsDiscordInvite(content string) bool {
	return inviteRe.MatchString(content)
}

type EvalInput struct {
	GuildID      string
	UserID       string
	ChannelID    string
	Content      string
	MentionCount int
	Now          time.Time
}

func EvaluateAutomod(in EvalInput, cfg Config, whitelist []string, tracker *SpamTracker) Evaluation {
	var violations []Violation
	now := in.Now
	if now.IsZero() {
		now = time.Now().UTC()
	}
	urls := ExtractURLs(in.Content)
	hasInvite := ContainsDiscordInvite(in.Content)

	if cfg.BlockInvites && hasInvite {
		violations = append(violations, Violation{Type: "invite", Detail: "Invitación de Discord no permitida"})
	}

	if cfg.BlockLinks && len(urls) > 0 {
		seen := make(map[string]bool)
		var blocked []string
		for _, raw := range urls {
			parsed, err := url.Parse(raw)
			if err != nil || parsed.Host == "" {
				if !seen[raw] {
					seen[raw] = true
					blocked = append(blocked, raw)
				}
				continue
			}
			if !IsDomainWhitelisted(parsed.Hostname(), whitelist) {
				h := NormalizeDomain(parsed.Hostname())
				if !seen[h] {
					seen[h] = true
					blocked = append(blocked, h)
				}
			}
		}
		if len(blocked) > 0 {
			violations = append(violations, Violation{
				Type:   "link",
				Detail: fmt.Sprintf("Enlace bloqueado (%s)", strings.Join(blocked, ", ")),
			})
		}
	}

	if cfg.MaxMentions > 0 && in.MentionCount > cfg.MaxMentions {
		violations = append(violations, Violation{
			Type:   "mass_mention",
			Detail: fmt.Sprintf("Menciones masivas (%d > %d)", in.MentionCount, cfg.MaxMentions),
		})
	}

	if len(cfg.BannedWords) > 0 && strings.TrimSpace(in.Content) != "" {
		norm := core.StripAccents(in.Content)
		for _, w := range cfg.BannedWords {
			target := core.StripAccents(strings.TrimSpace(w))
			if target == "" {
				continue
			}
			re := regexp.MustCompile(`(?i)(^|[^a-z0-9])` + regexp.QuoteMeta(target) + `([^a-z0-9]|$)`)
			if re.MatchString(norm) {
				violations = append(violations, Violation{
					Type:   "banned_word",
					Detail: fmt.Sprintf("Palabra prohibida detectada (%s)", w),
				})
				break
			}
		}
	}

	normContent := strings.ToLower(strings.TrimSpace(spaceRe.ReplaceAllString(in.Content, " ")))
	recent, distinctCh := tracker.RecordAndInspect(
		in.GuildID+":"+in.UserID,
		trackedMsg{
			ts:                now,
			channelID:         in.ChannelID,
			normalizedContent: normContent,
			hasLink:           len(urls) > 0 || hasInvite,
		},
		cfg.SpamWindow,
		cfg.CompromisedWindow,
	)

	suspected := false
	if distinctCh >= cfg.CompromisedChannelsThreshold && cfg.CompromisedChannelsThreshold > 0 {
		suspected = true
		violations = append(violations, Violation{
			Type:   "compromised_spam",
			Detail: fmt.Sprintf("Posible cuenta comprometida: spam/enlaces repetidos en %d canales", distinctCh),
		})
	} else if cfg.SpamMaxMessages > 0 && recent > cfg.SpamMaxMessages {
		violations = append(violations, Violation{
			Type:   "spam",
			Detail: fmt.Sprintf("Exceso de mensajes (%d en %ds)", recent, int(cfg.SpamWindow.Seconds())),
		})
	}

	return Evaluation{
		Violated:             len(violations) > 0,
		Violations:           violations,
		SuspectedCompromised: suspected,
	}
}
