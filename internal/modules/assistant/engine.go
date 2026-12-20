package assistant

import (
	"context"
	"math/rand"
	"regexp"
	"strings"
	"sync"

	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
)

type ScriptedResponse struct {
	ID              int      `json:"id"`
	Category        string   `json:"category"`
	TriggerKeywords []string `json:"triggerKeywords"`
	ChannelID       *string  `json:"channelId"`
	ResponseES      string   `json:"responseEs"`
	ResponseEN      string   `json:"responseEn"`
	Priority        int      `json:"priority"`
	Enabled         bool     `json:"enabled"`
}

type ChannelContextInfo struct {
	ChannelID      string `json:"channelId"`
	Label          string `json:"label"`
	Description    string `json:"description"`
	CustomRules    string `json:"customRules"`
	AllowAutoReply bool   `json:"allowAutoReply"`
}

type GenerateInput struct {
	Text           string
	ChannelID      string
	DefaultLang    string
	CategoryHint   string
	Responses      []ScriptedResponse
	ChannelContext *ChannelContextInfo
	GuildStats     *GuildStatsSnapshot
	AIProvider     IAProvider
	FlirtSeed      *int
	RNG            func() float64
}

type ReplyResult struct {
	Reply                  string `json:"reply"`
	Lang                   string `json:"lang"`
	Source                 string `json:"source"`
	Matched                bool   `json:"matched"`
	ShouldLogToGeneralLogs bool   `json:"shouldLogToGeneralLogs"`
	MatchedResponseID      int    `json:"matchedResponseId,omitempty"`
	MatchedIntentID        string `json:"matchedIntentId,omitempty"`
	SkillID                string `json:"skillId,omitempty"`
}

var (
	tokenCleanRe = regexp.MustCompile(`[^a-z0-9\s]+`)
	replyMu      sync.Mutex
	replyOrder   []string
	lastReplies  = make(map[string]string)
)

func rememberReply(channelID, reply string) {
	replyMu.Lock()
	defer replyMu.Unlock()
	if _, exists := lastReplies[channelID]; !exists {
		if len(lastReplies) >= 200 && len(replyOrder) > 0 {
			oldest := replyOrder[0]
			replyOrder = replyOrder[1:]
			delete(lastReplies, oldest)
		}
		replyOrder = append(replyOrder, channelID)
	}
	lastReplies[channelID] = reply
}

func pickNonRepeating(pool []string, channelID string, rng func() float64) string {
	if len(pool) == 0 {
		return ""
	}
	if len(pool) == 1 {
		return pool[0]
	}
	replyMu.Lock()
	last := lastReplies[channelID]
	replyMu.Unlock()

	var filtered []string
	for _, s := range pool {
		if s != last {
			filtered = append(filtered, s)
		}
	}
	src := filtered
	if len(src) == 0 {
		src = pool
	}
	idx := int(rng() * float64(len(src)))
	if idx >= len(src) {
		idx = len(src) - 1
	}
	return src[idx]
}

func isEditDistanceOne(a, b string) bool {
	if len(a)-len(b) > 1 || len(b)-len(a) > 1 {
		return false
	}
	if a == b {
		return true
	}
	i, j, edits := 0, 0, 0
	for i < len(a) && j < len(b) {
		if a[i] == b[j] {
			i++
			j++
			continue
		}
		edits++
		if edits > 1 {
			return false
		}
		if len(a) > len(b) {
			i++
		} else if len(b) > len(a) {
			j++
		} else {
			i++
			j++
		}
	}
	if i < len(a) || j < len(b) {
		edits++
	}
	return edits <= 1
}

// scoreKeywords matches multi-word phrases once and caps single-word matches to the BEST keyword per unique input token.
func scoreKeywords(normalizedText string, tokens []string, keywords []string) int {
	score := 0
	var singleKeywords []string
	for _, rawKw := range keywords {
		kw := core.StripAccents(strings.TrimSpace(rawKw))
		if kw == "" {
			continue
		}
		if strings.Contains(kw, " ") {
			if strings.Contains(normalizedText, kw) {
				score += 24
			}
		} else {
			singleKeywords = append(singleKeywords, kw)
		}
	}

	seenTokens := make(map[string]bool, len(tokens))
	for _, tok := range tokens {
		if seenTokens[tok] {
			continue
		}
		seenTokens[tok] = true
		best := 0
		for _, kw := range singleKeywords {
			if tok == kw {
				best = 14
				break
			}
			if len(kw) >= 5 && strings.Contains(tok, kw) {
				if 7 > best {
					best = 7
				}
			} else if len(kw) >= 5 && len(tok) >= 4 && isEditDistanceOne(tok, kw) {
				if 8 > best {
					best = 8
				}
			}
		}
		score += best
	}
	return score
}

func hasGreetingToken(tokens []string) bool {
	for _, t := range tokens {
		switch t {
		case "hola", "holi", "holis", "wenas", "buenas", "hello", "hey", "hi", "hiya":
			return true
		}
	}
	return false
}

func appendChannelRules(reply, lang string, chCtx *ChannelContextInfo) string {
	if chCtx == nil || strings.TrimSpace(chCtx.CustomRules) == "" {
		return reply
	}
	label := "Nota de este canal"
	if lang == "en" {
		label = "Channel note"
	}
	return reply + "\n\n📌 *" + label + ":* " + strings.TrimSpace(chCtx.CustomRules)
}

func pickFrom(pool []string, rng func() float64) string {
	if len(pool) == 0 {
		return ""
	}
	idx := int(rng() * float64(len(pool)))
	if idx >= len(pool) {
		idx = len(pool) - 1
	}
	return pool[idx]
}

func GenerateReply(ctx context.Context, in GenerateInput) ReplyResult {
	defLang := in.DefaultLang
	if defLang != "en" {
		defLang = "es"
	}
	lang := core.DetectLanguage(in.Text, defLang)
	rng := in.RNG
	if rng == nil {
		rng = rand.Float64
	}

	// 1. Seguridad estricta PRIMERO
	safety := CheckSevereSafety(in.Text)
	if safety.Blocked {
		return ReplyResult{
			Reply:                  safety.Reply(lang),
			Lang:                   lang,
			Source:                 "safety",
			Matched:                true,
			ShouldLogToGeneralLogs: safety.ShouldLogToGeneralLogs,
		}
	}

	// 2. Coqueteo o bromas ligeras hacia Nori
	if IsFlirting(in.Text) {
		seed := int(rng() * 1000)
		if in.FlirtSeed != nil {
			seed = *in.FlirtSeed
		}
		reply := GetFlirtReply(lang, seed)
		rememberReply(in.ChannelID, reply)
		return ReplyResult{
			Reply:   reply,
			Lang:    lang,
			Source:  "flirt",
			Matched: true,
		}
	}

	norm := core.StripAccents(in.Text)
	tokens := strings.Fields(tokenCleanRe.ReplaceAllString(norm, " "))
	greetingUsed := hasGreetingToken(tokens)

	// 3. Respuestas personalizadas del administrador en PostgreSQL
	var bestCustom *ScriptedResponse
	bestCustomScore := 0
	for i := range in.Responses {
		cand := &in.Responses[i]
		if !cand.Enabled {
			continue
		}
		if cand.ChannelID != nil && *cand.ChannelID != "" && *cand.ChannelID != in.ChannelID {
			continue
		}
		kwScore := scoreKeywords(norm, tokens, cand.TriggerKeywords)
		if kwScore == 0 {
			continue
		}
		score := kwScore + cand.Priority
		if cand.ChannelID != nil && *cand.ChannelID == in.ChannelID {
			score += 15
		}
		if in.CategoryHint != "" && cand.Category == in.CategoryHint {
			score += 12
		}
		if score > bestCustomScore {
			bestCustomScore = score
			bestCustom = cand
		}
	}
	if bestCustom != nil {
		coreTxt := bestCustom.ResponseES
		if lang == "en" {
			coreTxt = bestCustom.ResponseEN
		}
		reply := appendChannelRules(coreTxt, lang, in.ChannelContext)
		rememberReply(in.ChannelID, reply)
		return ReplyResult{
			Reply:             reply,
			Lang:              lang,
			Source:            "scripted",
			Matched:           true,
			MatchedResponseID: bestCustom.ID,
		}
	}

	// 4. Habilidades dinámicas sin API
	if skill := RunOfflineSkills(in.Text, lang, rng, in.GuildStats); skill != nil {
		prefix := ""
		if greetingUsed {
			if lang == "en" {
				prefix = "Hey! "
			} else {
				prefix = "¡Hola! "
			}
		}
		reply := prefix + skill.Reply
		rememberReply(in.ChannelID, reply)
		return ReplyResult{
			Reply:   reply,
			Lang:    lang,
			Source:  "skill",
			Matched: true,
			SkillID: skill.SkillID,
		}
	}

	// 5. Motor combinatorio integrado (tolerante a erratas + multi-intent)
	var bestIntent *BuiltinIntent
	bestIntentScore := 0
	for i := range BuiltinIntents {
		intent := &BuiltinIntents[i]
		kwScore := scoreKeywords(norm, tokens, intent.Keywords)
		if kwScore == 0 {
			continue
		}
		score := kwScore + intent.Priority
		if in.CategoryHint != "" && intent.Category == in.CategoryHint {
			score += 10
		}
		if score > bestIntentScore {
			bestIntentScore = score
			bestIntent = intent
		}
	}
	if bestIntent != nil {
		cores, openers, closers := bestIntent.CoresES, bestIntent.OpenersES, bestIntent.ClosersES
		if openers == nil {
			openers = defaultOpenersES
		}
		if closers == nil {
			closers = defaultClosersES
		}
		if lang == "en" {
			cores = bestIntent.CoresEN
			openers = bestIntent.OpenersEN
			closers = bestIntent.ClosersEN
			if openers == nil {
				openers = defaultOpenersEN
			}
			if closers == nil {
				closers = defaultClosersEN
			}
		}
		coreTxt := pickNonRepeating(cores, in.ChannelID, rng)
		opener := pickFrom(openers, rng)
		if greetingUsed && bestIntent.ID != "greeting" && bestIntent.ID != "good_morning" && bestIntent.ID != "good_afternoon" && bestIntent.ID != "good_night" {
			if lang == "en" {
				opener = "Hey! "
			} else {
				opener = "¡Hola! "
			}
		}
		closer := pickFrom(closers, rng)
		combined := strings.TrimSpace(opener + coreTxt + closer)
		reply := appendChannelRules(combined, lang, in.ChannelContext)
		rememberReply(in.ChannelID, reply)
		return ReplyResult{
			Reply:           reply,
			Lang:            lang,
			Source:          "builtin",
			Matched:         true,
			MatchedIntentID: bestIntent.ID,
		}
	}

	// 6. Proveedor de IA opcional (desactivado por defecto)
	if in.AIProvider != nil && in.AIProvider.Enabled() {
		if aiText, ok := in.AIProvider.Generate(ctx, in.Text, lang, in.ChannelContext); ok {
			rememberReply(in.ChannelID, aiText)
			return ReplyResult{Reply: aiText, Lang: lang, Source: "ai", Matched: true}
		}
	}

	// 7. Fallback consciente del contexto de canal
	if in.ChannelContext != nil && (strings.TrimSpace(in.ChannelContext.Description) != "" || strings.TrimSpace(in.ChannelContext.CustomRules) != "") {
		var parts []string
		lbl := in.ChannelContext.Label
		if lbl == "" {
			if lang == "en" {
				lbl = "this channel"
			} else {
				lbl = "este canal"
			}
		}
		if lang == "en" {
			parts = append(parts, "I do not have an exact script for that in **"+lbl+"**, so here is a quick reminder about this space:")
			if strings.TrimSpace(in.ChannelContext.Description) != "" {
				parts = append(parts, strings.TrimSpace(in.ChannelContext.Description))
			}
			if strings.TrimSpace(in.ChannelContext.CustomRules) != "" {
				parts = append(parts, "📌 **Rules:** "+strings.TrimSpace(in.ChannelContext.CustomRules))
			}
			parts = append(parts, "Need deeper help? Feel free to open a support ticket! 💙")
		} else {
			parts = append(parts, "No tengo un guion exacto para eso en **"+lbl+"**, pero te recuerdo el contexto de este espacio:")
			if strings.TrimSpace(in.ChannelContext.Description) != "" {
				parts = append(parts, strings.TrimSpace(in.ChannelContext.Description))
			}
			if strings.TrimSpace(in.ChannelContext.CustomRules) != "" {
				parts = append(parts, "📌 **Reglas:** "+strings.TrimSpace(in.ChannelContext.CustomRules))
			}
			parts = append(parts, "Si necesitas ayuda más específica, ¡abre un ticket de soporte! 💙")
		}
		reply := strings.Join(parts, "\n")
		rememberReply(in.ChannelID, reply)
		return ReplyResult{Reply: reply, Lang: lang, Source: "fallback", Matched: false}
	}

	var bucket []string
	trimmed := strings.TrimSpace(in.Text)
	if strings.ContainsAny(trimmed, "?¿") {
		bucket = fallbackQuestionES
		if lang == "en" {
			bucket = fallbackQuestionEN
		}
	} else if strings.ContainsAny(trimmed, "!¡") {
		bucket = fallbackExclES
		if lang == "en" {
			bucket = fallbackExclEN
		}
	} else {
		bucket = fallbackGenES
		if lang == "en" {
			bucket = fallbackGenEN
		}
	}
	reply := pickNonRepeating(bucket, in.ChannelID, rng)
	rememberReply(in.ChannelID, reply)
	return ReplyResult{Reply: reply, Lang: lang, Source: "fallback", Matched: false}
}
