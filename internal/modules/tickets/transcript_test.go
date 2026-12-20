package tickets

import (
	"strings"
	"testing"
	"time"

	"github.com/bwmarrin/discordgo"
)

func TestGenerateTicketTranscriptHTML_EscapesXSSAndRendersContent(t *testing.T) {
	now := time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC)
	html := GenerateTicketTranscriptHTML(TranscriptData{
		GuildName:     "TFLives <script>alert(1)</script>",
		ChannelName:   "ticket-0007",
		TicketNumber:  7,
		CategoryLabel: "Soporte General",
		CreatorTag:    "Alice",
		CreatorID:     "111222333",
		ClaimedByTag:  "ModBob",
		ClosedByTag:   "ModBob",
		CloseReason:   "Resuelto <img src=x onerror=alert(2)>",
		CreatedAt:     now,
		ClosedAt:      now.Add(15 * time.Minute),
		Messages: []TranscriptMessage{
			{
				ID:        "m1",
				AuthorTag: "Alice",
				AuthorID:  "111222333",
				RoleColor: "#509efc",
				Content:   "Hola <script>evil()</script> mira https://modrinth.com/mod/sodium",
				Timestamp: now,
				Attachments: []TranscriptAttachment{
					{Name: "bad.html", URL: "javascript:alert(3)", ContentType: "text/html", Size: 10},
					{Name: "shot.png", URL: "https://cdn.discordapp.com/attachments/1/2/shot.png", ContentType: "image/png", Size: 2048},
				},
				Embeds: []TranscriptEmbed{
					{Title: "Embed <b>Title</b>", Description: "Detalle", Color: "#509efc", Footer: "Nori"},
				},
			},
		},
	})

	if strings.Contains(html, "<script>alert(1)</script>") || strings.Contains(html, "<script>evil()</script>") {
		t.Fatal("raw <script> tag must be escaped in transcript HTML")
	}
	if strings.Contains(html, "<img src=x onerror=alert(2)>") {
		t.Fatal("raw <img> tag must be escaped in close reason")
	}
	if strings.Contains(html, "javascript:alert(3)") {
		t.Fatal("javascript: URL must be stripped/sanitized")
	}
	if !strings.Contains(html, "https://modrinth.com/mod/sodium") {
		t.Fatal("safe https URL must be preserved")
	}
	if !strings.Contains(html, "shot.png") || !strings.Contains(html, "#509efc") || !strings.Contains(html, "#0007") {
		t.Fatal("expected attachment, Nori color, and ticket number in HTML")
	}
}

func TestBuildOpenTicketButtons_NoRenameButton(t *testing.T) {
	for _, claimed := range []bool{false, true} {
		rows := BuildOpenTicketButtons(claimed)
		var labels, ids []string
		for _, r := range rows {
			ar, ok := r.(discordgo.ActionsRow)
			if !ok {
				continue
			}
			for _, comp := range ar.Components {
				if btn, ok := comp.(discordgo.Button); ok {
					labels = append(labels, strings.ToLower(btn.Label))
					ids = append(ids, strings.ToLower(btn.CustomID))
				}
			}
		}
		if len(ids) != 4 {
			t.Fatalf("expected exactly 4 buttons in open ticket, got %d (%v)", len(ids), ids)
		}
		for idx := range ids {
			if strings.Contains(ids[idx], "rename") || strings.Contains(labels[idx], "renombrar") {
				t.Fatalf("tickets must NEVER include a rename button (found id=%s label=%s)", ids[idx], labels[idx])
			}
		}
	}
}
