package core

import (
	"bytes"
	"context"
	"testing"
)

func TestCardInterpolationAndMerge(t *testing.T) {
	vars := CardTemplateVars{
		User:        "<@123>",
		Username:    "nori_fan",
		DisplayName: "Nori Fan",
		Server:      "TFLives",
		MemberCount: 420,
		BoostCount:  14,
		BoostTier:   3,
	}
	got := InterpolateCardText("Hola {displayName} ({username}) en {server} #{memberCount} boosts={boostCount} tier={boostTier}", vars)
	want := "Hola Nori Fan (nori_fan) en TFLives #420 boosts=14 tier=3"
	if got != want {
		t.Fatalf("got %q, want %q", got, want)
	}

	def := DefaultWelcomeCardConfig()
	bad := ImageCardConfig{
		Width:            99999,
		Height:           5,
		BackgroundPreset: "unknown",
		OverlayOpacity:   9.9,
		BorderColor:      "not-hex",
		Avatar:           CardAvatarElement{Size: 10, BorderColor: "bad"},
		Title:            CardTextElement{FontSize: 500, Color: "xyz", Align: "justify"},
	}
	merged := MergeCardConfig(def, &bad)
	if merged.Width != def.Width || merged.Height != def.Height || merged.BackgroundPreset != def.BackgroundPreset {
		t.Fatalf("expected bounds reset, got %+v", merged)
	}
	if merged.OverlayOpacity != 0.85 {
		t.Fatalf("expected overlay clamped to 0.85, got %v", merged.OverlayOpacity)
	}
	if merged.BorderColor != def.BorderColor || merged.Title.Align != def.Title.Align {
		t.Fatalf("expected hex/align fallback, got %+v", merged)
	}
}

func TestRenderCustomCardPNG_AllFontsAndLayouts(t *testing.T) {
	pngMagic := []byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A}
	vars := CardTemplateVars{
		Username:    "tester",
		DisplayName: "Tester",
		Server:      "TFLives",
		MemberCount: 100,
		BoostCount:  7,
		BoostTier:   2,
	}

	for _, f := range CardFontOptions {
		cfg := DefaultWelcomeCardConfig()
		cfg.FontFamily = f.ID
		out, err := RenderCustomCardPNG(cfg, vars)
		if err != nil {
			t.Fatalf("font %s failed: %v", f.ID, err)
		}
		if len(out) < 1000 || !bytes.HasPrefix(out, pngMagic) {
			t.Fatalf("font %s returned invalid PNG (len=%d)", f.ID, len(out))
		}
	}

	for name, layout := range CardLayoutPresets {
		cfg := DefaultBoostCardConfig()
		cfg.Avatar.X, cfg.Avatar.Y, cfg.Avatar.Size = layout.Avatar.X, layout.Avatar.Y, layout.Avatar.Size
		cfg.Title.X, cfg.Title.Y, cfg.Title.Align = layout.Title.X, layout.Title.Y, layout.Title.Align
		cfg.Username.X, cfg.Username.Y, cfg.Username.Align = layout.Username.X, layout.Username.Y, layout.Username.Align
		cfg.Subtitle.X, cfg.Subtitle.Y, cfg.Subtitle.Align = layout.Subtitle.X, layout.Subtitle.Y, layout.Subtitle.Align
		out, err := RenderCustomCardPNG(cfg, vars)
		if err != nil || !bytes.HasPrefix(out, pngMagic) {
			t.Fatalf("layout %s failed: err=%v len=%d", name, err, len(out))
		}
	}
}

func TestLoadImageFromSource_RejectsUnsafeSchemes(t *testing.T) {
	bad := []string{"", "file:///etc/passwd", "javascript:alert(1)", "ftp://example.com/a.png", "data:image/png;base64,!!!invalid!!!"}
	for _, s := range bad {
		if _, err := loadImageFromSource(context.Background(), s); err == nil {
			t.Errorf("expected error for unsafe source %q", s)
		}
	}
}
