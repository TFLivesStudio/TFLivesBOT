package tickets

import (
	"fmt"
	"html"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
)

type TranscriptEmbedField struct {
	Name   string
	Value  string
	Inline bool
}

type TranscriptEmbed struct {
	Title       string
	Description string
	Color       string
	Fields      []TranscriptEmbedField
	Footer      string
}

type TranscriptAttachment struct {
	Name        string
	URL         string
	ContentType string
	Size        int
}

type TranscriptMessage struct {
	ID          string
	AuthorTag   string
	AuthorID    string
	AvatarURL   string
	RoleColor   string
	IsBot       bool
	IsStaff     bool
	Content     string
	Timestamp   time.Time
	Edited      bool
	Embeds      []TranscriptEmbed
	Attachments []TranscriptAttachment
}

type TranscriptData struct {
	GuildName     string
	ChannelName   string
	TicketNumber  int
	CategoryLabel string
	CreatorTag    string
	CreatorID     string
	ClaimedByTag  string
	ClosedByTag   string
	CloseReason   string
	CreatedAt     time.Time
	ClosedAt      time.Time
	Messages      []TranscriptMessage
}

var (
	hex6Re      = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)
	inlineCodeR = regexp.MustCompile("`([^`\\n]+)`")
	boldRe      = regexp.MustCompile(`\*\*([^*]+)\*\*`)
	italicRe    = regexp.MustCompile(`\*([^*]+)\*`)
	safeLinkRe  = regexp.MustCompile(`https?://[^\s<>]+`)
	imgExtRe    = regexp.MustCompile(`(?i)\.(png|jpe?g|gif|webp)$`)
)

func EscapeHTML(in string) string {
	return html.EscapeString(in)
}

func SanitizeURL(raw string) string {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return "#"
	}
	return u.String()
}

func renderSafeMarkdown(raw string) string {
	out := html.EscapeString(raw)
	out = inlineCodeR.ReplaceAllString(out, "<code>$1</code>")
	out = boldRe.ReplaceAllString(out, "<strong>$1</strong>")
	out = italicRe.ReplaceAllString(out, "<em>$1</em>")
	out = safeLinkRe.ReplaceAllStringFunc(out, func(match string) string {
		clean := SanitizeURL(strings.ReplaceAll(match, "&amp;", "&"))
		if clean == "#" {
			return match
		}
		return fmt.Sprintf(`<a href="%s" target="_blank" rel="noopener noreferrer">%s</a>`, html.EscapeString(clean), match)
	})
	return strings.ReplaceAll(out, "\n", "<br>")
}

func initials(name string) string {
	parts := strings.FieldsFunc(strings.TrimSpace(name), func(r rune) bool {
		return r == ' ' || r == '.' || r == '_' || r == '-'
	})
	if len(parts) == 0 {
		return "?"
	}
	if len(parts) == 1 {
		r := []rune(parts[0])
		if len(r) > 2 {
			r = r[:2]
		}
		return strings.ToUpper(string(r))
	}
	return strings.ToUpper(string([]rune(parts[0])[0]) + string([]rune(parts[1])[0]))
}

func formatBytes(sz int) string {
	if sz <= 0 {
		return ""
	}
	if sz < 1024 {
		return fmt.Sprintf("%d B", sz)
	}
	if sz < 1024*1024 {
		return fmt.Sprintf("%.1f KB", float64(sz)/1024)
	}
	return fmt.Sprintf("%.2f MB", float64(sz)/(1024*1024))
}

func formatTS(t time.Time) string {
	if t.IsZero() {
		return "—"
	}
	return t.UTC().Format("2006-01-02 15:04:05 UTC")
}

func GenerateTicketTranscriptHTML(data TranscriptData) string {
	var msgHTML strings.Builder
	for _, m := range data.Messages {
		safeAv := SanitizeURL(m.AvatarURL)
		avEl := fmt.Sprintf(`<div class="avatar avatar-fallback">%s</div>`, EscapeHTML(initials(m.AuthorTag)))
		if safeAv != "#" {
			avEl = fmt.Sprintf(`<img class="avatar" src="%s" alt="%s">`, EscapeHTML(safeAv), EscapeHTML(m.AuthorTag))
		}
		colStyle := ""
		if hex6Re.MatchString(m.RoleColor) {
			colStyle = fmt.Sprintf(` style="color:%s"`, m.RoleColor)
		}
		badges := ""
		if m.IsBot {
			badges += `<span class="badge badge-bot">BOT</span>`
		}
		if m.IsStaff {
			badges += `<span class="badge badge-staff">STAFF</span>`
		}
		contentEl := ""
		if m.Content != "" {
			ed := ""
			if m.Edited {
				ed = ` <span class="edited">(editado)</span>`
			}
			contentEl = fmt.Sprintf(`<div class="content">%s%s</div>`, renderSafeMarkdown(m.Content), ed)
		}
		var embedsEl strings.Builder
		for _, emb := range m.Embeds {
			bCol := config.NoriColorHex
			if hex6Re.MatchString(emb.Color) {
				bCol = emb.Color
			}
			embedsEl.WriteString(fmt.Sprintf(`<div class="embed" style="border-left-color:%s">`, bCol))
			if emb.Title != "" {
				embedsEl.WriteString(fmt.Sprintf(`<div class="embed-title">%s</div>`, EscapeHTML(emb.Title)))
			}
			if emb.Description != "" {
				embedsEl.WriteString(fmt.Sprintf(`<div class="embed-desc">%s</div>`, renderSafeMarkdown(emb.Description)))
			}
			if len(emb.Fields) > 0 {
				embedsEl.WriteString(`<div class="embed-fields">`)
				for _, f := range emb.Fields {
					cls := "embed-field"
					if f.Inline {
						cls += " inline"
					}
					embedsEl.WriteString(fmt.Sprintf(`<div class="%s"><div class="embed-field-name">%s</div><div class="embed-field-value">%s</div></div>`, cls, EscapeHTML(f.Name), renderSafeMarkdown(f.Value)))
				}
				embedsEl.WriteString(`</div>`)
			}
			if emb.Footer != "" {
				embedsEl.WriteString(fmt.Sprintf(`<div class="embed-footer">%s</div>`, EscapeHTML(emb.Footer)))
			}
			embedsEl.WriteString(`</div>`)
		}
		var attsEl strings.Builder
		for _, att := range m.Attachments {
			safeURL := SanitizeURL(att.URL)
			sz := formatBytes(att.Size)
			if sz != "" {
				sz = " (" + sz + ")"
			}
			if (strings.HasPrefix(att.ContentType, "image/") || imgExtRe.MatchString(att.Name)) && safeURL != "#" {
				attsEl.WriteString(fmt.Sprintf(`<div class="attachment-image-wrap"><a href="%s" target="_blank" rel="noopener noreferrer"><img class="attachment-image" src="%s" alt="%s"></a><div class="attachment-caption">%s%s</div></div>`, EscapeHTML(safeURL), EscapeHTML(safeURL), EscapeHTML(att.Name), EscapeHTML(att.Name), EscapeHTML(sz)))
			} else {
				attsEl.WriteString(fmt.Sprintf(`<div class="attachment-file">📎 <a href="%s" target="_blank" rel="noopener noreferrer">%s</a><span class="file-size">%s</span></div>`, EscapeHTML(safeURL), EscapeHTML(att.Name), EscapeHTML(sz)))
			}
		}

		msgHTML.WriteString(fmt.Sprintf(`<article class="message" id="msg-%s"><div class="avatar-col">%s</div><div class="body-col"><div class="meta"><span class="author"%s>%s</span>%s<span class="timestamp">%s</span></div>%s%s%s</div></article>`,
			EscapeHTML(m.ID), avEl, colStyle, EscapeHTML(m.AuthorTag), badges, EscapeHTML(formatTS(m.Timestamp)), contentEl, embedsEl.String(), attsEl.String()))
	}

	claimed := data.ClaimedByTag
	if claimed == "" {
		claimed = "Sin reclamar"
	}
	code := fmt.Sprintf("%04d", data.TicketNumber)
	body := msgHTML.String()
	if body == "" {
		body = `<div class="empty">No se registraron mensajes en este ticket.</div>`
	}

	return fmt.Sprintf(`<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>Transcripción Ticket #%s — %s</title>
<style>
:root{--bg-primary:#313338;--bg-secondary:#2b2d31;--bg-tertiary:#1e1f22;--text-normal:#dbdee1;--text-muted:#949ba4;--header-primary:#f2f3f5;--accent:%s;--divider:#3f4147}
*{box-sizing:border-box}body{margin:0;font-family:"gg sans","Segoe UI",Helvetica,Arial,sans-serif;background:var(--bg-primary);color:var(--text-normal);line-height:1.45}
header{background:var(--bg-tertiary);border-bottom:3px solid var(--accent);padding:20px 24px}.header-title{margin:0;font-size:20px;color:var(--header-primary);display:flex;align-items:center;gap:10px}
.header-pill{background:var(--accent);color:#fff;font-size:12px;font-weight:700;padding:3px 9px;border-radius:999px}
.summary-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-top:14px;background:var(--bg-secondary);padding:14px;border-radius:8px;border:1px solid var(--divider)}
.summary-item{font-size:13px}.summary-label{color:var(--text-muted);font-size:11px;text-transform:uppercase}.summary-value{color:var(--header-primary);font-weight:600;margin-top:2px;word-break:break-word}
main{max-width:1040px;margin:0 auto;padding:16px 20px 40px}.message{display:flex;gap:14px;padding:8px 12px;border-radius:6px}.message:hover{background:rgba(0,0,0,.08)}
.avatar-col{flex:0 0 40px}.avatar{width:40px;height:40px;border-radius:50%%;object-fit:cover;display:block}.avatar-fallback{background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px}
.body-col{flex:1;min-width:0}.meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.author{font-weight:600;color:var(--header-primary);font-size:15px}
.badge{font-size:10px;font-weight:700;padding:1px 5px;border-radius:4px;text-transform:uppercase;color:#fff}.badge-bot{background:#5865f2}.badge-staff{background:var(--accent)}
.timestamp{font-size:12px;color:var(--text-muted)}.content{margin-top:2px;font-size:15px;word-wrap:break-word}.content code{background:var(--bg-tertiary);padding:1px 5px;border-radius:4px;font-size:13px}
a{color:#6ab5ff;text-decoration:none}a:hover{text-decoration:underline}.edited{font-size:11px;color:var(--text-muted)}
.embed{margin-top:6px;background:var(--bg-secondary);border-left:4px solid var(--accent);border-radius:4px;padding:10px 14px;max-width:560px}
.embed-title{color:var(--header-primary);font-weight:700;font-size:14px;margin-bottom:4px}.embed-desc{font-size:14px}.embed-fields{display:flex;flex-wrap:wrap;gap:10px;margin-top:8px}
.embed-field{flex:1 1 100%%;min-width:140px}.embed-field.inline{flex:1 1 calc(33%% - 10px)}.embed-field-name{font-size:12px;font-weight:700;color:var(--header-primary)}.embed-field-value{font-size:13px}
.embed-footer{margin-top:8px;font-size:11px;color:var(--text-muted)}.attachment-image-wrap{margin-top:6px}.attachment-image{max-width:420px;max-height:320px;border-radius:6px;display:block;border:1px solid var(--divider)}
.attachment-caption,.file-size{font-size:12px;color:var(--text-muted)}.attachment-file{margin-top:6px;display:inline-flex;align-items:center;gap:8px;background:var(--bg-secondary);border:1px solid var(--divider);border-radius:6px;padding:8px 12px}
footer{text-align:center;color:var(--text-muted);font-size:12px;padding:18px;border-top:1px solid var(--divider);background:var(--bg-tertiary)}.empty{color:var(--text-muted);text-align:center;padding:36px 0}
</style></head>
<body>
<header>
  <h1 class="header-title"><span>#%s</span><span class="header-pill">Ticket #%s</span></h1>
  <div class="summary-grid">
    <div class="summary-item"><div class="summary-label">Servidor</div><div class="summary-value">%s</div></div>
    <div class="summary-item"><div class="summary-label">Categoría</div><div class="summary-value">%s</div></div>
    <div class="summary-item"><div class="summary-label">Abierto por</div><div class="summary-value">%s (%s)</div></div>
    <div class="summary-item"><div class="summary-label">Atendido por</div><div class="summary-value">%s</div></div>
    <div class="summary-item"><div class="summary-label">Cerrado por</div><div class="summary-value">%s</div></div>
    <div class="summary-item"><div class="summary-label">Motivo de cierre</div><div class="summary-value">%s</div></div>
    <div class="summary-item"><div class="summary-label">Fecha apertura</div><div class="summary-value">%s</div></div>
    <div class="summary-item"><div class="summary-label">Fecha cierre</div><div class="summary-value">%s</div></div>
  </div>
</header>
<main>%s</main>
<footer>Transcripción generada automáticamente por <strong>Nori (TFLivesBOT Go)</strong> • %d mensajes registrados</footer>
</body></html>`,
		EscapeHTML(code), EscapeHTML(data.GuildName), config.NoriColorHex,
		EscapeHTML(data.ChannelName), EscapeHTML(code),
		EscapeHTML(data.GuildName), EscapeHTML(data.CategoryLabel),
		EscapeHTML(data.CreatorTag), EscapeHTML(data.CreatorID),
		EscapeHTML(claimed), EscapeHTML(data.ClosedByTag),
		EscapeHTML(data.CloseReason), EscapeHTML(formatTS(data.CreatedAt)),
		EscapeHTML(formatTS(data.ClosedAt)), body, len(data.Messages),
	)
}
