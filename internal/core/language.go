package core

import (
	"regexp"
	"strings"
	"unicode"

	"golang.org/x/text/runes"
	"golang.org/x/text/transform"
	"golang.org/x/text/unicode/norm"
)

type LanguageAnalysis struct {
	Lang    string  `json:"lang"`
	ESScore float64 `json:"esScore"`
	ENScore float64 `json:"enScore"`
}

var (
	codeFenceRe     = regexp.MustCompile("(?s)```.*?```")
	inlineCodeRe    = regexp.MustCompile("`[^`]*`")
	urlStripRe      = regexp.MustCompile(`(?i)https?://\S+`)
	customEmojiRe   = regexp.MustCompile(`<a?:\w+:\d+>`)
	mentionStripRe  = regexp.MustCompile(`<@[!&]?\d+>|<#\d+>`)
	esCharsRe       = regexp.MustCompile(`[áéíóúüñ¿¡ÁÉÍÓÚÜÑ]`)
	enContractionRe = regexp.MustCompile(`(?i)\b(?:i'm|don't|can't|won't|isn't|aren't|it's|that's|what's|you're|we're|they're|i've|you've|didn't|doesn't|wouldn't|couldn't|shouldn't|i'll|you'll)\b`)
	nonWordTokenRe  = regexp.MustCompile(`[^a-záéíóúüñ'\s]+`)
)

var esStrong = map[string]bool{
	"el": true, "la": true, "los": true, "las": true, "un": true, "una": true, "unos": true, "unas": true,
	"de": true, "del": true, "al": true, "que": true, "en": true, "por": true, "para": true, "con": true,
	"sin": true, "sobre": true, "entre": true, "desde": true, "hasta": true, "como": true, "pero": true,
	"sino": true, "porque": true, "aunque": true, "si": true, "muy": true, "mas": true, "más": true,
	"ya": true, "tambien": true, "también": true, "eso": true, "esa": true, "este": true, "esta": true,
	"esto": true, "estos": true, "estas": true, "ese": true, "aquel": true, "aqui": true, "aquí": true,
	"alli": true, "allí": true, "alla": true, "allá": true, "donde": true, "dónde": true, "cuando": true,
	"cuándo": true, "quien": true, "quién": true, "cual": true, "cuál": true, "hay": true, "soy": true,
	"eres": true, "es": true, "somos": true, "son": true, "estoy": true, "estás": true, "está": true,
	"estamos": true, "están": true, "tengo": true, "tienes": true, "tiene": true, "tenemos": true,
	"tienen": true, "puedo": true, "puedes": true, "puede": true, "podemos": true, "quiero": true,
	"quieres": true, "quiere": true, "voy": true, "vas": true, "va": true, "vamos": true, "hacer": true,
	"hago": true, "hola": true, "gracias": true, "ayuda": true, "necesito": true, "favor": true,
	"buenas": true, "buenos": true, "dias": true, "días": true, "tardes": true, "noches": true,
	"adios": true, "adiós": true, "bien": true, "mal": true, "mi": true, "mis": true, "tu": true,
	"tus": true, "su": true, "sus": true, "me": true, "te": true, "se": true, "nos": true, "le": true,
	"les": true, "lo": true, "todo": true, "todos": true, "nada": true, "algo": true, "alguien": true,
	"nadie": true, "uno": true, "dos": true, "tres": true, "otra": true, "otro": true, "otros": true,
	"otras": true, "casate": true, "cásate": true, "conmigo": true, "hermosa": true, "bonita": true,
	"linda": true, "guapa": true, "amor": true, "servidor": true, "nivel": true, "reporte": true,
	"comprar": true, "pagos": true, "soporte": true, "alianza": true, "falla": true, "funciona": true,
	"problema": true, "pregunta": true, "respuesta": true, "usuario": true, "canal": true, "rol": true,
	"roles": true, "cuenta": true, "banear": true, "silenciar": true, "advertencia": true, "broma": true,
	"podrias": true, "podrías": true, "quisiera": true, "claro": true, "ahora": true, "hoy": true,
	"mañana": true, "ayer": true, "siempre": true, "nunca": true, "solo": true, "sólo": true,
	"saber": true, "ver": true, "dar": true, "regla": true, "reglas": true, "tira": true, "cuantos": true,
	"cuántos": true, "elige": true, "cualquiera": true,
}

var enStrong = map[string]bool{
	"the": true, "an": true, "and": true, "or": true, "but": true, "if": true, "then": true, "else": true,
	"when": true, "where": true, "what": true, "which": true, "who": true, "whom": true, "why": true,
	"how": true, "is": true, "are": true, "am": true, "was": true, "were": true, "be": true, "been": true,
	"being": true, "have": true, "has": true, "had": true, "do": true, "does": true, "did": true,
	"will": true, "would": true, "shall": true, "should": true, "can": true, "could": true, "may": true,
	"might": true, "must": true, "with": true, "without": true, "from": true, "into": true, "about": true,
	"after": true, "before": true, "between": true, "under": true, "over": true, "for": true, "to": true,
	"of": true, "in": true, "on": true, "at": true, "by": true, "this": true, "that": true, "these": true,
	"those": true, "it": true, "its": true, "you": true, "your": true, "yours": true, "we": true,
	"our": true, "ours": true, "they": true, "their": true, "theirs": true, "he": true, "him": true,
	"his": true, "she": true, "her": true, "hers": true, "my": true, "mine": true, "us": true, "them": true,
	"not": true, "dont": true, "don't": true, "cant": true, "can't": true, "wont": true, "won't": true,
	"isnt": true, "isn't": true, "arent": true, "aren't": true, "im": true, "i'm": true, "ive": true,
	"i've": true, "youre": true, "you're": true, "whats": true, "what's": true, "thats": true,
	"that's": true, "hello": true, "hey": true, "hi": true, "thanks": true, "thank": true, "please": true,
	"help": true, "need": true, "want": true, "know": true, "like": true, "love": true, "good": true,
	"great": true, "bad": true, "best": true, "very": true, "much": true, "more": true, "some": true,
	"any": true, "all": true, "here": true, "there": true, "now": true, "today": true, "tomorrow": true,
	"yesterday": true, "always": true, "never": true, "only": true, "just": true, "because": true,
	"while": true, "still": true, "marry": true, "beautiful": true, "cute": true, "pretty": true,
	"girlfriend": true, "sweetheart": true, "level": true, "report": true, "appeal": true, "buy": true,
	"purchase": true, "payment": true, "payments": true, "support": true, "issue": true, "working": true,
	"broken": true, "question": true, "answer": true, "user": true, "channel": true, "role": true,
	"account": true, "timeout": true, "mute": true, "sorry": true, "sure": true, "yes": true,
	"anyone": true, "someone": true, "something": true, "nothing": true, "everything": true, "rules": true,
	"flip": true, "roll": true, "coin": true, "dice": true,
}

var ambiguousWords = map[string]bool{
	"no": true, "a": true, "ok": true, "okay": true, "ban": true, "kick": true, "mod": true, "mods": true,
	"admin": true, "staff": true, "discord": true, "nori": true, "bot": true, "server": true, "bug": true,
	"bugs": true, "ticket": true, "tickets": true, "xp": true, "rank": true, "top": true, "boost": true,
	"link": true, "links": true, "spam": true, "scam": true, "minecraft": true, "modrinth": true,
	"tflives": true, "id": true, "ping": true, "lag": true, "vip": true, "pro": true, "error": true,
	"logs": true, "log": true, "dm": true, "lol": true, "xd": true, "gg": true, "nsfw": true, "warn": true,
}

func stripNoise(raw string) string {
	s := codeFenceRe.ReplaceAllString(raw, " ")
	s = inlineCodeRe.ReplaceAllString(s, " ")
	s = urlStripRe.ReplaceAllString(s, " ")
	s = customEmojiRe.ReplaceAllString(s, " ")
	s = mentionStripRe.ReplaceAllString(s, " ")
	return strings.TrimSpace(s)
}

func AnalyzeLanguage(rawText, defaultLang string) LanguageAnalysis {
	if defaultLang != "en" {
		defaultLang = "es"
	}
	cleaned := stripNoise(rawText)
	if cleaned == "" {
		return LanguageAnalysis{Lang: defaultLang}
	}

	var esScore, enScore float64
	if m := esCharsRe.FindAllString(cleaned, -1); len(m) > 0 {
		esScore += float64(len(m)) * 2.5
	}
	if m := enContractionRe.FindAllString(cleaned, -1); len(m) > 0 {
		enScore += float64(len(m)) * 2.5
	}

	lowered := strings.ToLower(cleaned)
	lowered = nonWordTokenRe.ReplaceAllString(lowered, " ")
	for _, token := range strings.Fields(lowered) {
		if ambiguousWords[token] {
			continue
		}
		isES := esStrong[token]
		isEN := enStrong[token]
		if isES && !isEN {
			esScore += 1.5
		} else if isEN && !isES {
			enScore += 1.5
		} else if len([]rune(token)) >= 4 {
			if hasAnySuffix(token, "ción", "sión", "mente", "ando", "iendo", "idad", "amos", "emos", "imos", "aron", "ieron") {
				esScore += 1.0
			} else if hasAnySuffix(token, "tion", "sion", "ment", "ness", "able", "ible", "ing", "ous", "ful", "less", "ght") {
				enScore += 1.0
			}
		}
	}

	if esScore == enScore {
		return LanguageAnalysis{Lang: defaultLang, ESScore: esScore, ENScore: enScore}
	}
	lang := "es"
	if enScore > esScore {
		lang = "en"
	}
	return LanguageAnalysis{Lang: lang, ESScore: esScore, ENScore: enScore}
}

func DetectLanguage(rawText, defaultLang string) string {
	return AnalyzeLanguage(rawText, defaultLang).Lang
}

func hasAnySuffix(s string, suffixes ...string) bool {
	for _, suf := range suffixes {
		if strings.HasSuffix(s, suf) {
			return true
		}
	}
	return false
}

func StripAccents(input string) string {
	t := transform.Chain(norm.NFD, runes.Remove(runes.In(unicode.Mn)), norm.NFC)
	res, _, err := transform.String(t, input)
	if err != nil {
		return strings.ToLower(input)
	}
	return strings.ToLower(res)
}
