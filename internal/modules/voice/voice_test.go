package voice

import (
	"testing"

	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/bwmarrin/discordgo"
)

func TestVoiceDefaultsAndControlButtons(t *testing.T) {
	def := Definition()
	if !def.DefaultEnabled || def.Key != config.ModuleJoinToCreate {
		t.Fatalf("Join-to-Create must be enabled by default: %+v", def)
	}
	if lim, ok := def.DefaultConfig["defaultUserLimit"].(int); !ok || lim != 5 {
		t.Fatalf("defaultUserLimit must be 5, got %#v", def.DefaultConfig["defaultUserLimit"])
	}

	rows := BuildVoiceControlComponents(false, false)
	seen := make(map[string]bool)
	for _, r := range rows {
		ar := r.(discordgo.ActionsRow)
		for _, c := range ar.Components {
			btn := c.(discordgo.Button)
			seen[btn.CustomID] = true
		}
	}
	want := []string{
		"voice:btn:limit",
		"voice:btn:rename",
		"voice:btn:togglelock",
		"voice:btn:togglehide",
		"voice:btn:permit",
		"voice:btn:kick",
		"voice:btn:transfer",
	}
	for _, id := range want {
		if !seen[id] {
			t.Errorf("missing voice control button %s", id)
		}
	}
}
