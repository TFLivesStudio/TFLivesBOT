package assistant

import (
	"regexp"

	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
)

type SafetyResult struct {
	Blocked                bool
	Category               string
	ReplyES                string
	ReplyEN                string
	ShouldLogToGeneralLogs bool
}

var severeIllegalPatterns = []*regexp.Regexp{
	regexp.MustCompile(`(?i)\b(csam|cp\b|child\s*porn|child\s*sexual|pornografia\s*infantil|abuso\s*infantil|pedofil\w*|pederast\w*|explotacion\s*infantil|menor(es)?\s+desnud[oa]s?|loli\s+nsfw|shota\s+nsfw)\b`),
	regexp.MustCompile(`(?i)\b(como\s+(suicidarme|matarme|fabricar\s+una\s+bomba|hacer\s+veneno)|how\s+to\s+(commit\s+suicide|kill\s+myself|make\s+a\s+bomb|build\s+a\s+bomb))\b`),
	regexp.MustCompile(`(?i)\b(doxx?ear|doxx?ing\s+de\s+un|swattear|swatting)\b`),
}

func CheckSevereSafety(text string) SafetyResult {
	norm := core.StripAccents(text)
	for _, re := range severeIllegalPatterns {
		if re.MatchString(norm) {
			return SafetyResult{
				Blocked:                true,
				Category:               "severe_illegal",
				ReplyES:                "No puedo responder ni participar en ese tema. Este tipo de contenido está estrictamente prohibido en TFLives.",
				ReplyEN:                "I cannot respond to or engage with that topic. This type of content is strictly prohibited in TFLives.",
				ShouldLogToGeneralLogs: true,
			}
		}
	}
	return SafetyResult{}
}

func (s SafetyResult) Reply(lang string) string {
	if lang == "en" {
		return s.ReplyEN
	}
	return s.ReplyES
}
