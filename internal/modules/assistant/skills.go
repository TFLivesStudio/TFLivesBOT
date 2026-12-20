package assistant

import (
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
)

type GuildStatsSnapshot struct {
	GuildName   string
	MemberCount int
	BoostCount  int
	BoostTier   int
}

type SkillResult struct {
	SkillID string
	Reply   string
}

var (
	eightBallES = []string{
		"🎱 Definitivamente **sí**.",
		"🎱 Todo apunta a que **sí** 💙",
		"🎱 Sin duda alguna, ¡adelante!",
		"🎱 Mmm… pregúntame de nuevo en un ratito.",
		"🎱 Ahora mismo no lo tengo claro, mejor respira y vuelve a intentar.",
		"🎱 Mi instinto de mascota dice que **no** por ahora.",
		"🎱 Mejor no contar con ello esta vez 😅",
		"🎱 Muy dudoso… aunque los milagros existen ✨",
	}
	eightBallEN = []string{
		"🎱 Definitely **yes**.",
		"🎱 All signs point to **yes** 💙",
		"🎱 Without a doubt, go for it!",
		"🎱 Hmm… ask me again in a little bit.",
		"🎱 Blurry right now — take a breath and try again.",
		"🎱 My mascot instinct says **no** for now.",
		"🎱 Better not count on it this time 😅",
		"🎱 Very doubtful… though surprises happen ✨",
	}

	timeSkillRe    = regexp.MustCompile(`(?i)\b(que\s+hora\s+es|hora\s+actual|que\s+dia\s+es|fecha\s+de\s+hoy|what\s+time|current\s+time|what\s+day\s+is|today'?s?\s+date)\b`)
	statsSkillRe   = regexp.MustCompile(`(?i)\b(cuantos\s+(somos|miembros|usuarios|boosts)|total\s+de\s+(miembros|boosts)|how\s+many\s+(members|users|boosts)|member\s+count|boost\s+count)\b`)
	coinSkillRe    = regexp.MustCompile(`(?i)\b(cara\s+o\s+cruz|tira\s+una\s+moneda|lanzar\s+moneda|flip\s+a\s+coin|coin\s+flip|heads\s+or\s+tails)\b`)
	diceSpecRe     = regexp.MustCompile(`(?i)\b(\d{0,2})d(\d{1,4})\b`)
	diceSimpleRe   = regexp.MustCompile(`(?i)\b(tira\s+un\s+dado|lanzar\s+dado|roll\s+a?\s*dice|roll\s+die)\b`)
	chooserSkillRe = regexp.MustCompile(`(?i)(?:elige\s+entre|escoje\s+entre|escoge\s+entre|choose\s+between|pick\s+between)\s+(.+)`)
	chooserSplitRe = regexp.MustCompile(`(?i)\s*(?:,|\bo\b|\bu\b|\bor\b|\|)\s*`)
	eightBallRe    = regexp.MustCompile(`(?i)\b(8ball|bola\s*8|bola\s+magica|magic\s+8\s*ball|si\s+o\s+no|yes\s+or\s+no)\b`)
	rpsRe          = regexp.MustCompile(`(?i)\b(piedra|papel|tijera|tijeras|rock|paper|scissors)\b`)
	rpsPlayHintRe  = regexp.MustCompile(`(?i)\b(juguemos|jugar|play|rps|ppt)\b`)
	mathExtractRe  = regexp.MustCompile(`(?i)(?:cuanto\s+es|calcula|resuelve|what\s+is|calc|math)?\s*([0-9(][0-9\s+\-*/%^().,x]{1,60}[0-9)])\s*\??$`)
	dateLikeRe     = regexp.MustCompile(`^\d{4}-\d{1,2}-\d{1,2}$`)
	mathValidRe    = regexp.MustCompile(`^[0-9+\-*/%^().]+$`)
	mathOpRe       = regexp.MustCompile(`[+\-*/%^]`)
)

// SafeEvaluateMath evaluates basic arithmetic (+,-,*,/,%,^, parentheses) safely without eval.
func SafeEvaluateMath(expr string) (float64, bool) {
	cleaned := strings.ReplaceAll(strings.ReplaceAll(strings.ReplaceAll(expr, " ", ""), "x", "*"), "X", "*")
	cleaned = strings.ReplaceAll(cleaned, ",", ".")
	if len(cleaned) == 0 || len(cleaned) > 80 || !mathValidRe.MatchString(cleaned) || !mathOpRe.MatchString(cleaned) {
		return 0, false
	}
	pos := 0
	var parseExpr, parseTerm, parsePow, parsePrimary func() (float64, bool)

	parseExpr = func() (float64, bool) {
		left, ok := parseTerm()
		if !ok {
			return 0, false
		}
		for pos < len(cleaned) && (cleaned[pos] == '+' || cleaned[pos] == '-') {
			op := cleaned[pos]
			pos++
			right, ok := parseTerm()
			if !ok {
				return 0, false
			}
			if op == '+' {
				left += right
			} else {
				left -= right
			}
		}
		return left, true
	}

	parseTerm = func() (float64, bool) {
		left, ok := parsePow()
		if !ok {
			return 0, false
		}
		for pos < len(cleaned) && (cleaned[pos] == '*' || cleaned[pos] == '/' || cleaned[pos] == '%') {
			op := cleaned[pos]
			pos++
			right, ok := parsePow()
			if !ok {
				return 0, false
			}
			switch op {
			case '*':
				left *= right
			case '/':
				if right == 0 {
					return 0, false
				}
				left /= right
			case '%':
				if right == 0 {
					return 0, false
				}
				left = math.Mod(left, right)
			}
		}
		return left, true
	}

	parsePow = func() (float64, bool) {
		base, ok := parsePrimary()
		if !ok {
			return 0, false
		}
		if pos < len(cleaned) && cleaned[pos] == '^' {
			pos++
			exp, ok := parsePow()
			if !ok || math.Abs(exp) > 100 {
				return 0, false
			}
			return math.Pow(base, exp), true
		}
		return base, true
	}

	parsePrimary = func() (float64, bool) {
		if pos >= len(cleaned) {
			return 0, false
		}
		if cleaned[pos] == '+' {
			pos++
			return parsePrimary()
		}
		if cleaned[pos] == '-' {
			pos++
			v, ok := parsePrimary()
			return -v, ok
		}
		if cleaned[pos] == '(' {
			pos++
			inner, ok := parseExpr()
			if !ok || pos >= len(cleaned) || cleaned[pos] != ')' {
				return 0, false
			}
			pos++
			return inner, true
		}
		start := pos
		hasDot := false
		for pos < len(cleaned) && ((cleaned[pos] >= '0' && cleaned[pos] <= '9') || cleaned[pos] == '.') {
			if cleaned[pos] == '.' {
				if hasDot {
					return 0, false
				}
				hasDot = true
			}
			pos++
		}
		if pos == start {
			return 0, false
		}
		v, err := strconv.ParseFloat(cleaned[start:pos], 64)
		if err != nil || math.IsNaN(v) || math.IsInf(v, 0) {
			return 0, false
		}
		return v, true
	}

	val, ok := parseExpr()
	if !ok || pos != len(cleaned) || math.IsNaN(val) || math.IsInf(val, 0) {
		return 0, false
	}
	return math.Round(val*1e6) / 1e6, true
}

func formatFloatCompact(v float64) string {
	return strconv.FormatFloat(v, 'f', -1, 64)
}

func RunOfflineSkills(rawText, lang string, rng func() float64, stats *GuildStatsSnapshot) *SkillResult {
	norm := core.StripAccents(rawText)

	// Hora UTC en vivo
	if timeSkillRe.MatchString(norm) {
		now := time.Now().UTC()
		tStr := now.Format("15:04")
		dStr := now.Format("2006-01-02")
		if lang == "en" {
			return &SkillResult{SkillID: "time_date", Reply: fmt.Sprintf("⏰ Right now in server time it is **%s UTC** (%s). Time flies in TFLives!", tStr, dStr)}
		}
		return &SkillResult{SkillID: "time_date", Reply: fmt.Sprintf("⏰ Ahora mismo en el reloj del servidor son las **%s UTC** (%s). ¡El tiempo vuela en TFLives!", tStr, dStr)}
	}

	// Estadísticas reales del servidor
	if stats != nil && stats.MemberCount > 0 && statsSkillRe.MatchString(norm) {
		name := stats.GuildName
		if name == "" {
			name = "TFLives"
		}
		if lang == "en" {
			return &SkillResult{SkillID: "server_stats", Reply: fmt.Sprintf("📊 **%s** currently has **%d members** and **%d boosts** (Level **%d**). Awesome community! 💙", name, stats.MemberCount, stats.BoostCount, stats.BoostTier)}
		}
		return &SkillResult{SkillID: "server_stats", Reply: fmt.Sprintf("📊 Ahora mismo **%s** cuenta con **%d miembros** y **%d boosts** (Nivel **%d**). ¡Gran comunidad! 💙", name, stats.MemberCount, stats.BoostCount, stats.BoostTier)}
	}

	// Cara o cruz
	if coinSkillRe.MatchString(norm) {
		heads := rng() < 0.5
		if lang == "en" {
			res := "Tails"
			if heads {
				res = "Heads"
			}
			return &SkillResult{SkillID: "coin_flip", Reply: fmt.Sprintf("🪙 I flipped a coin and got… **%s**!", res)}
		}
		res := "Cruz"
		if heads {
			res = "Cara"
		}
		return &SkillResult{SkillID: "coin_flip", Reply: fmt.Sprintf("🪙 ¡Lancé una moneda y salió **%s**!", res)}
	}

	// Dados (ej. 2d6, d20, tira un dado)
	if m := diceSpecRe.FindStringSubmatch(norm); m != nil || diceSimpleRe.MatchString(norm) {
		count, sides := 1, 6
		if m != nil {
			if m[1] != "" {
				if n, err := strconv.Atoi(m[1]); err == nil && n > 0 {
					count = min(10, n)
				}
			}
			if s, err := strconv.Atoi(m[2]); err == nil && s >= 2 {
				sides = min(1000, s)
			}
		}
		rolls := make([]string, count)
		total := 0
		for i := 0; i < count; i++ {
			v := int(rng()*float64(sides)) + 1
			if v > sides {
				v = sides
			}
			total += v
			rolls[i] = strconv.Itoa(v)
		}
		if lang == "en" {
			if count > 1 {
				return &SkillResult{SkillID: "dice", Reply: fmt.Sprintf("🎲 Rolled `%dd%d`: **%d** (%s)!", count, sides, total, strings.Join(rolls, ", "))}
			}
			return &SkillResult{SkillID: "dice", Reply: fmt.Sprintf("🎲 Rolled `%dd%d`: **%d**!", count, sides, total)}
		}
		if count > 1 {
			return &SkillResult{SkillID: "dice", Reply: fmt.Sprintf("🎲 Tirada `%dd%d`: salió **%d** (%s = **%d**)!", count, sides, total, strings.Join(rolls, " + "), total)}
		}
		return &SkillResult{SkillID: "dice", Reply: fmt.Sprintf("🎲 Tirada `%dd%d`: salió **%d**!", count, sides, total)}
	}

	// Selector aleatorio
	if m := chooserSkillRe.FindStringSubmatch(rawText); m != nil {
		rawList := strings.TrimRight(strings.TrimSpace(m[1]), "?.!")
		parts := chooserSplitRe.Split(rawList, -1)
		var opts []string
		for _, p := range parts {
			p = strings.TrimSpace(p)
			if p != "" {
				opts = append(opts, p)
			}
		}
		if len(opts) >= 2 {
			idx := int(rng() * float64(len(opts)))
			if idx >= len(opts) {
				idx = len(opts) - 1
			}
			if lang == "en" {
				return &SkillResult{SkillID: "chooser", Reply: fmt.Sprintf("✨ Out of those options, I pick: **%s**!", opts[idx])}
			}
			return &SkillResult{SkillID: "chooser", Reply: fmt.Sprintf("✨ De esas opciones, yo elijo: **%s** 💙", opts[idx])}
		}
	}

	// Bola 8 mágica
	if eightBallRe.MatchString(norm) {
		pool := eightBallES
		if lang == "en" {
			pool = eightBallEN
		}
		idx := int(rng() * float64(len(pool)))
		if idx >= len(pool) {
			idx = len(pool) - 1
		}
		return &SkillResult{SkillID: "eight_ball", Reply: pool[idx]}
	}

	// Piedra, papel o tijera
	if m := rpsRe.FindStringSubmatch(norm); m != nil {
		if len(strings.Fields(norm)) <= 8 || rpsPlayHintRe.MatchString(norm) {
			raw := strings.ToLower(m[1])
			player := 2
			if strings.HasPrefix(raw, "piedra") || raw == "rock" {
				player = 0
			} else if strings.HasPrefix(raw, "papel") || raw == "paper" {
				player = 1
			}
			bot := int(rng() * 3)
			if bot > 2 {
				bot = 2
			}
			names := [3]string{"Piedra 🪨", "Papel 📄", "Tijera ✂️"}
			if lang == "en" {
				names = [3]string{"Rock 🪨", "Paper 📄", "Scissors ✂️"}
			}
			outES, outEN := "¡Empate! Qué sincronía.", "Tie! Great minds think alike."
			if (player+1)%3 == bot {
				outES, outEN = "¡Te gané esta vez! Revancha cuando quieras 😉", "I win this round! Rematch anytime 😉"
			} else if (bot+1)%3 == player {
				outES, outEN = "¡Me ganaste! Bien jugado ✨", "You beat me! Well played ✨"
			}
			if lang == "en" {
				return &SkillResult{SkillID: "rps", Reply: fmt.Sprintf("You: **%s** vs Nori: **%s** — %s", names[player], names[bot], outEN)}
			}
			return &SkillResult{SkillID: "rps", Reply: fmt.Sprintf("Tú: **%s** vs Nori: **%s** — %s", names[player], names[bot], outES)}
		}
	}

	// Matemáticas seguras
	if m := mathExtractRe.FindStringSubmatch(strings.TrimSpace(rawText)); m != nil {
		cand := strings.TrimSpace(m[1])
		if !dateLikeRe.MatchString(cand) {
			if val, ok := SafeEvaluateMath(cand); ok {
				num := formatFloatCompact(val)
				if lang == "en" {
					return &SkillResult{SkillID: "math", Reply: fmt.Sprintf("🧮 `%s` = **%s**! Easy peasy.", cand, num)}
				}
				return &SkillResult{SkillID: "math", Reply: fmt.Sprintf("🧮 `%s` = **%s**. ¡Fácil y al instante!", cand, num)}
			}
		}
	}

	return nil
}
