package core

import (
	"bytes"
	"context"
	"encoding/base64"
	"fmt"
	"image"
	"image/color"
	_ "image/gif"
	_ "image/jpeg"
	"image/png"
	"io"
	"math"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"golang.org/x/image/draw"
	"golang.org/x/image/font"
	"golang.org/x/image/font/gofont/gobold"
	"golang.org/x/image/font/gofont/goitalic"
	"golang.org/x/image/font/gofont/gomono"
	"golang.org/x/image/font/gofont/gomonobold"
	"golang.org/x/image/font/gofont/goregular"
	"golang.org/x/image/font/gofont/gosmallcaps"
	"golang.org/x/image/font/opentype"
	"golang.org/x/image/math/fixed"
	_ "golang.org/x/image/webp"
)

type CardFontOption struct {
	ID    string `json:"id"`
	Label string `json:"label"`
	Stack string `json:"stack"`
}

type CardTextElement struct {
	Text     string  `json:"text"`
	X        float64 `json:"x"`
	Y        float64 `json:"y"`
	FontSize float64 `json:"fontSize"`
	Color    string  `json:"color"`
	Align    string  `json:"align"`
	Bold     bool    `json:"bold"`
}

type CardAvatarElement struct {
	X           float64 `json:"x"`
	Y           float64 `json:"y"`
	Size        float64 `json:"size"`
	BorderColor string  `json:"borderColor"`
	BorderWidth float64 `json:"borderWidth"`
}

type ImageCardConfig struct {
	Width            int               `json:"width"`
	Height           int               `json:"height"`
	BackgroundPreset string            `json:"backgroundPreset"`
	BackgroundURL    string            `json:"backgroundUrl"`
	OverlayOpacity   float64           `json:"overlayOpacity"`
	BorderColor      string            `json:"borderColor"`
	FontFamily       string            `json:"fontFamily"`
	Avatar           CardAvatarElement `json:"avatar"`
	Title            CardTextElement   `json:"title"`
	Username         CardTextElement   `json:"username"`
	Subtitle         CardTextElement   `json:"subtitle"`
}

type CardLayoutPoint struct {
	X     float64 `json:"x"`
	Y     float64 `json:"y"`
	Size  float64 `json:"size,omitempty"`
	Align string  `json:"align,omitempty"`
}

type CardLayoutPreset struct {
	Label    string          `json:"label"`
	Avatar   CardLayoutPoint `json:"avatar"`
	Title    CardLayoutPoint `json:"title"`
	Username CardLayoutPoint `json:"username"`
	Subtitle CardLayoutPoint `json:"subtitle"`
}

type CardBgPreset struct {
	Label string    `json:"label"`
	Stops [3]string `json:"stops"`
}

type CardTemplateVars struct {
	User        string
	Username    string
	DisplayName string
	Server      string
	MemberCount int
	BoostCount  int
	BoostTier   int
	AvatarURL   string
}

var CardFontOptions = []CardFontOption{
	{ID: "moderna", Label: "Moderna Sans", Stack: "'Liberation Sans', 'DejaVu Sans', 'Segoe UI', Arial, sans-serif"},
	{ID: "elegante", Label: "Elegante Serif", Stack: "'Liberation Serif', 'DejaVu Serif', Georgia, serif"},
	{ID: "tech", Label: "Tech Mono", Stack: "'Liberation Mono', 'DejaVu Sans Mono', Consolas, monospace"},
	{ID: "editorial", Label: "Editorial Clásica", Stack: "'Bitstream Charter', 'FreeSerif', Georgia, serif"},
	{ID: "geometrica", Label: "Geométrica Suave", Stack: "'FreeSans', 'DejaVu Sans', Verdana, sans-serif"},
	{ID: "display", Label: "Display Impacto", Stack: "Impact, 'DejaVu Sans', sans-serif"},
}

var CardPresets = map[string]CardBgPreset{
	"tflives-blue": {Label: "TFLives Azul (#509efc)", Stops: [3]string{"#0d1b2a", "#1b3a5f", "#509efc"}},
	"midnight":     {Label: "Medianoche Discord", Stops: [3]string{"#111214", "#1e1f22", "#2b2d31"}},
	"aurora":       {Label: "Aurora Boreal", Stops: [3]string{"#0b192c", "#1e4e79", "#00b4d8"}},
	"cyber-navy":   {Label: "Cyber Navy", Stops: [3]string{"#0f172a", "#1e3a8a", "#3b82f6"}},
	"obsidian":     {Label: "Obsidiana & Nori", Stops: [3]string{"#09090b", "#18181b", "#2563eb"}},
}

var CardLayoutPresets = map[string]CardLayoutPreset{
	"classic-left": {
		Label:    "Clásico Izquierda",
		Avatar:   CardLayoutPoint{X: 155, Y: 170, Size: 168},
		Title:    CardLayoutPoint{X: 280, Y: 120, Align: "left"},
		Username: CardLayoutPoint{X: 280, Y: 178, Align: "left"},
		Subtitle: CardLayoutPoint{X: 280, Y: 230, Align: "left"},
	},
	"centered": {
		Label:    "Centrado Elegante",
		Avatar:   CardLayoutPoint{X: 450, Y: 102, Size: 132},
		Title:    CardLayoutPoint{X: 450, Y: 210, Align: "center"},
		Username: CardLayoutPoint{X: 450, Y: 256, Align: "center"},
		Subtitle: CardLayoutPoint{X: 450, Y: 298, Align: "center"},
	},
	"compact-right": {
		Label:    "Banner Derecha",
		Avatar:   CardLayoutPoint{X: 745, Y: 170, Size: 168},
		Title:    CardLayoutPoint{X: 620, Y: 120, Align: "right"},
		Username: CardLayoutPoint{X: 620, Y: 178, Align: "right"},
		Subtitle: CardLayoutPoint{X: 620, Y: 230, Align: "right"},
	},
}

var hexColorRe = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

var (
	fontsOnce   sync.Once
	parsedFonts map[string]*opentype.Font
)

func initFonts() {
	fontsOnce.Do(func() {
		parsedFonts = make(map[string]*opentype.Font)
		load := func(name string, data []byte) {
			if f, err := opentype.Parse(data); err == nil {
				parsedFonts[name] = f
			}
		}
		load("regular", goregular.TTF)
		load("bold", gobold.TTF)
		load("italic", goitalic.TTF)
		load("mono", gomono.TTF)
		load("monobold", gomonobold.TTF)
		load("smallcaps", gosmallcaps.TTF)
	})
}

func resolveFontFace(family string, bold bool, size float64) (font.Face, error) {
	initFonts()
	if size < 10 {
		size = 10
	}
	if size > 96 {
		size = 96
	}
	var chosen *opentype.Font
	switch strings.ToLower(strings.TrimSpace(family)) {
	case "tech", "courier new", "monospace":
		if bold {
			chosen = parsedFonts["monobold"]
		} else {
			chosen = parsedFonts["mono"]
		}
	case "elegante", "editorial", "georgia", "serif":
		if bold {
			chosen = parsedFonts["bold"]
		} else {
			chosen = parsedFonts["italic"]
		}
	case "display", "impact":
		chosen = parsedFonts["smallcaps"]
	default:
		if bold {
			chosen = parsedFonts["bold"]
		} else {
			chosen = parsedFonts["regular"]
		}
	}
	if chosen == nil {
		chosen = parsedFonts["regular"]
	}
	return opentype.NewFace(chosen, &opentype.FaceOptions{
		Size:    size,
		DPI:     72,
		Hinting: font.HintingFull,
	})
}

func DefaultWelcomeCardConfig() ImageCardConfig {
	return ImageCardConfig{
		Width:            900,
		Height:           340,
		BackgroundPreset: "tflives-blue",
		OverlayOpacity:   0.35,
		BorderColor:      config.NoriColorHex,
		FontFamily:       "moderna",
		Avatar: CardAvatarElement{
			X: 155, Y: 170, Size: 168, BorderColor: config.NoriColorHex, BorderWidth: 6,
		},
		Title: CardTextElement{
			Text: "¡BIENVENIDO/A A {server}!", X: 280, Y: 120, FontSize: 34, Color: "#509efc", Align: "left", Bold: true,
		},
		Username: CardTextElement{
			Text: "{displayName}", X: 280, Y: 178, FontSize: 44, Color: "#ffffff", Align: "left", Bold: true,
		},
		Subtitle: CardTextElement{
			Text: "Eres el miembro #{memberCount} • ¡Pásala genial!", X: 280, Y: 230, FontSize: 22, Color: "#dbdee1", Align: "left", Bold: false,
		},
	}
}

func DefaultBoostCardConfig() ImageCardConfig {
	return ImageCardConfig{
		Width:            900,
		Height:           340,
		BackgroundPreset: "cyber-navy",
		OverlayOpacity:   0.38,
		BorderColor:      "#f47fff",
		FontFamily:       "moderna",
		Avatar: CardAvatarElement{
			X: 155, Y: 170, Size: 168, BorderColor: "#f47fff", BorderWidth: 6,
		},
		Title: CardTextElement{
			Text: "¡GRACIAS POR EL SERVER BOOST!", X: 280, Y: 120, FontSize: 30, Color: "#f47fff", Align: "left", Bold: true,
		},
		Username: CardTextElement{
			Text: "{displayName}", X: 280, Y: 178, FontSize: 44, Color: "#ffffff", Align: "left", Bold: true,
		},
		Subtitle: CardTextElement{
			Text: "{server} ahora tiene {boostCount} boosts (Nivel {boostTier})", X: 280, Y: 230, FontSize: 21, Color: "#dbdee1", Align: "left", Bold: false,
		},
	}
}

func InterpolateCardText(template string, vars CardTemplateVars) string {
	display := vars.DisplayName
	if display == "" {
		display = vars.Username
	}
	user := vars.User
	if user == "" {
		user = display
	}
	r := strings.NewReplacer(
		"{user}", user,
		"{username}", vars.Username,
		"{displayName}", display,
		"{server}", vars.Server,
		"{memberCount}", strconv.Itoa(vars.MemberCount),
		"{boostCount}", strconv.Itoa(vars.BoostCount),
		"{boostTier}", strconv.Itoa(vars.BoostTier),
	)
	return r.Replace(template)
}

func MergeCardConfig(defaults ImageCardConfig, override *ImageCardConfig) ImageCardConfig {
	if override == nil {
		return defaults
	}
	out := *override
	if out.Width < 400 || out.Width > 1400 {
		out.Width = defaults.Width
	}
	if out.Height < 200 || out.Height > 700 {
		out.Height = defaults.Height
	}
	if _, ok := CardPresets[out.BackgroundPreset]; !ok {
		out.BackgroundPreset = defaults.BackgroundPreset
	}
	if out.OverlayOpacity < 0 {
		out.OverlayOpacity = 0
	} else if out.OverlayOpacity > 0.85 {
		out.OverlayOpacity = 0.85
	}
	if !hexColorRe.MatchString(out.BorderColor) {
		out.BorderColor = defaults.BorderColor
	}
	if strings.TrimSpace(out.FontFamily) == "" {
		out.FontFamily = defaults.FontFamily
	}
	if out.Avatar.Size < 40 || out.Avatar.Size > 360 {
		out.Avatar.Size = defaults.Avatar.Size
	}
	if !hexColorRe.MatchString(out.Avatar.BorderColor) {
		out.Avatar.BorderColor = defaults.Avatar.BorderColor
	}
	normalizeText := func(el *CardTextElement, def CardTextElement) {
		if el.FontSize < 10 || el.FontSize > 96 {
			el.FontSize = def.FontSize
		}
		if !hexColorRe.MatchString(el.Color) {
			el.Color = def.Color
		}
		if el.Align != "left" && el.Align != "center" && el.Align != "right" {
			el.Align = def.Align
		}
	}
	normalizeText(&out.Title, defaults.Title)
	normalizeText(&out.Username, defaults.Username)
	normalizeText(&out.Subtitle, defaults.Subtitle)
	return out
}

func parseHexColor(hex string, fallback color.NRGBA) color.NRGBA {
	if !hexColorRe.MatchString(hex) {
		return fallback
	}
	v, err := strconv.ParseUint(hex[1:], 16, 32)
	if err != nil {
		return fallback
	}
	return color.NRGBA{
		R: uint8(v >> 16),
		G: uint8((v >> 8) & 0xff),
		B: uint8(v & 0xff),
		A: 255,
	}
}

func lerpU8(a, b uint8, t float64) uint8 {
	return uint8(float64(a) + (float64(b)-float64(a))*t)
}

func drawGradientBG(dst *image.NRGBA, preset string) {
	p, ok := CardPresets[preset]
	if !ok {
		p = CardPresets["tflives-blue"]
	}
	c0 := parseHexColor(p.Stops[0], color.NRGBA{13, 27, 42, 255})
	c1 := parseHexColor(p.Stops[1], color.NRGBA{27, 58, 95, 255})
	c2 := parseHexColor(p.Stops[2], color.NRGBA{80, 158, 252, 255})

	b := dst.Bounds()
	w := float64(b.Dx())
	h := float64(b.Dy())
	for y := 0; y < b.Dy(); y++ {
		for x := 0; x < b.Dx(); x++ {
			t := (float64(x)/w + float64(y)/h) * 0.5
			var c color.NRGBA
			if t < 0.55 {
				u := t / 0.55
				c = color.NRGBA{lerpU8(c0.R, c1.R, u), lerpU8(c0.G, c1.G, u), lerpU8(c0.B, c1.B, u), 255}
			} else {
				u := (t - 0.55) / 0.45
				c = color.NRGBA{lerpU8(c1.R, c2.R, u), lerpU8(c1.G, c2.G, u), lerpU8(c1.B, c2.B, u), 255}
			}
			dst.SetNRGBA(x, y, c)
		}
	}

	// Destellos suaves decorativos
	drawSoftCircle(dst, w*0.88, h*0.16, h*0.48, color.NRGBA{255, 255, 255, 16})
	drawSoftCircle(dst, w*0.10, h*0.92, h*0.36, color.NRGBA{255, 255, 255, 14})
}

func blendPixel(dst *image.NRGBA, x, y int, src color.NRGBA) {
	if !image.Pt(x, y).In(dst.Bounds()) || src.A == 0 {
		return
	}
	d := dst.NRGBAAt(x, y)
	sa := float64(src.A) / 255.0
	da := float64(d.A) / 255.0
	oa := sa + da*(1-sa)
	if oa == 0 {
		return
	}
	r := (float64(src.R)*sa + float64(d.R)*da*(1-sa)) / oa
	g := (float64(src.G)*sa + float64(d.G)*da*(1-sa)) / oa
	b := (float64(src.B)*sa + float64(d.B)*da*(1-sa)) / oa
	dst.SetNRGBA(x, y, color.NRGBA{uint8(r), uint8(g), uint8(b), uint8(oa * 255)})
}

func drawSoftCircle(dst *image.NRGBA, cx, cy, radius float64, c color.NRGBA) {
	minX := max(0, int(cx-radius-1))
	maxX := min(dst.Bounds().Dx()-1, int(cx+radius+1))
	minY := max(0, int(cy-radius-1))
	maxY := min(dst.Bounds().Dy()-1, int(cy+radius+1))
	for y := minY; y <= maxY; y++ {
		for x := minX; x <= maxX; x++ {
			dist := math.Hypot(float64(x)-cx, float64(y)-cy)
			if dist <= radius {
				blendPixel(dst, x, y, c)
			}
		}
	}
}

func drawRadialGlow(dst *image.NRGBA, cx, cy, innerR, outerR float64, base color.NRGBA) {
	minX := max(0, int(cx-outerR))
	maxX := min(dst.Bounds().Dx()-1, int(cx+outerR))
	minY := max(0, int(cy-outerR))
	maxY := min(dst.Bounds().Dy()-1, int(cy+outerR))
	for y := minY; y <= maxY; y++ {
		for x := minX; x <= maxX; x++ {
			dist := math.Hypot(float64(x)-cx, float64(y)-cy)
			if dist >= outerR {
				continue
			}
			var alpha float64
			if dist <= innerR {
				alpha = 0.32
			} else {
				alpha = 0.32 * (1 - (dist-innerR)/(outerR-innerR))
			}
			blendPixel(dst, x, y, color.NRGBA{base.R, base.G, base.B, uint8(alpha * 255)})
		}
	}
}

func roundedRectSDF(x, y, w, h, r float64) float64 {
	dx := math.Abs(x-w/2) - (w/2 - r)
	dy := math.Abs(y-h/2) - (h/2 - r)
	outside := math.Hypot(math.Max(dx, 0), math.Max(dy, 0))
	inside := math.Min(math.Max(dx, dy), 0)
	return outside + inside - r
}

func applyRoundedBorder(dst *image.NRGBA, cornerR, borderW float64, borderColor color.NRGBA) {
	w := float64(dst.Bounds().Dx())
	h := float64(dst.Bounds().Dy())
	for y := 0; y < dst.Bounds().Dy(); y++ {
		for x := 0; x < dst.Bounds().Dx(); x++ {
			sdf := roundedRectSDF(float64(x)+0.5, float64(y)+0.5, w, h, cornerR)
			if sdf > 0.5 {
				dst.SetNRGBA(x, y, color.NRGBA{})
			} else if sdf >= -borderW {
				blendPixel(dst, x, y, borderColor)
			}
		}
	}
}

func loadImageFromSource(ctx context.Context, src string) (image.Image, error) {
	trimmed := strings.TrimSpace(src)
	if trimmed == "" {
		return nil, fmt.Errorf("empty image source")
	}
	if strings.HasPrefix(trimmed, "data:image/") {
		idx := strings.Index(trimmed, ",")
		if idx == -1 {
			return nil, fmt.Errorf("invalid data uri")
		}
		raw, err := base64.StdEncoding.DecodeString(trimmed[idx+1:])
		if err != nil {
			return nil, err
		}
		if len(raw) > 650_000 {
			return nil, fmt.Errorf("image too large")
		}
		img, _, err := image.Decode(bytes.NewReader(raw))
		return img, err
	}
	if !strings.HasPrefix(trimmed, "http://") && !strings.HasPrefix(trimmed, "https://") {
		return nil, fmt.Errorf("unsupported scheme")
	}
	reqCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, trimmed, nil)
	if err != nil {
		return nil, err
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("http status %d", resp.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, 3_500_001))
	if err != nil || len(data) > 3_500_000 {
		return nil, fmt.Errorf("image fetch limit exceeded")
	}
	img, _, err := image.Decode(bytes.NewReader(data))
	return img, err
}

func drawCover(dst *image.NRGBA, src image.Image) {
	dw := dst.Bounds().Dx()
	dh := dst.Bounds().Dy()
	sw := src.Bounds().Dx()
	sh := src.Bounds().Dy()
	if sw == 0 || sh == 0 {
		return
	}
	scale := math.Max(float64(dw)/float64(sw), float64(dh)/float64(sh))
	newW := int(math.Ceil(float64(sw) * scale))
	newH := int(math.Ceil(float64(sh) * scale))
	scaled := image.NewNRGBA(image.Rect(0, 0, newW, newH))
	draw.CatmullRom.Scale(scaled, scaled.Bounds(), src, src.Bounds(), draw.Over, nil)
	offsetX := (newW - dw) / 2
	offsetY := (newH - dh) / 2
	draw.Draw(dst, dst.Bounds(), scaled, image.Pt(offsetX, offsetY), draw.Src)
}

func drawAvatar(dst *image.NRGBA, av CardAvatarElement, avatarImg image.Image, fallbackInitial, fontFamily string) {
	r := av.Size / 2
	borderCol := parseHexColor(av.BorderColor, color.NRGBA{80, 158, 252, 255})
	drawRadialGlow(dst, av.X, av.Y, r*0.7, r+36, borderCol)
	drawSoftCircle(dst, av.X, av.Y, r+math.Max(0, av.BorderWidth), borderCol)

	diameter := int(math.Round(av.Size))
	if diameter < 16 {
		diameter = 16
	}
	scaled := image.NewNRGBA(image.Rect(0, 0, diameter, diameter))
	if avatarImg != nil {
		drawCover(scaled, avatarImg)
	} else {
		bg := color.NRGBA{43, 45, 49, 255}
		for y := 0; y < diameter; y++ {
			for x := 0; x < diameter; x++ {
				scaled.SetNRGBA(x, y, bg)
			}
		}
		if face, err := resolveFontFace(fontFamily, true, r*0.85); err == nil {
			defer face.Close()
			d := &font.Drawer{
				Dst:  scaled,
				Src:  image.NewUniform(color.White),
				Face: face,
			}
			initial := strings.ToUpper(fallbackInitial)
			if len([]rune(initial)) > 1 {
				initial = string([]rune(initial)[:1])
			}
			adv := d.MeasureString(initial).Ceil()
			d.Dot = fixed.P((diameter-adv)/2, (diameter+int(r*0.55))/2)
			d.DrawString(initial)
		}
	}

	left := int(math.Round(av.X - r))
	top := int(math.Round(av.Y - r))
	for y := 0; y < diameter; y++ {
		for x := 0; x < diameter; x++ {
			px := left + x
			py := top + y
			dist := math.Hypot(float64(px)-av.X, float64(py)-av.Y)
			if dist <= r {
				blendPixel(dst, px, py, scaled.NRGBAAt(x, y))
			}
		}
	}
}

func drawTextElement(dst *image.NRGBA, el CardTextElement, fontFamily, text string) {
	safe := strings.TrimSpace(text)
	if safe == "" {
		return
	}
	face, err := resolveFontFace(fontFamily, el.Bold, el.FontSize)
	if err != nil {
		return
	}
	defer face.Close()

	col := parseHexColor(el.Color, color.NRGBA{255, 255, 255, 255})
	measure := (&font.Drawer{Face: face}).MeasureString(safe).Ceil()
	x := int(math.Round(el.X))
	switch el.Align {
	case "center":
		x -= measure / 2
	case "right":
		x -= measure
	}
	metrics := face.Metrics()
	ascent := metrics.Ascent.Ceil()
	descent := metrics.Descent.Ceil()
	y := int(math.Round(el.Y)) + (ascent-descent)/2

	// Sombra suave para máxima legibilidad sobre cualquier fondo
	shadow := &font.Drawer{
		Dst:  dst,
		Src:  image.NewUniform(color.NRGBA{0, 0, 0, 175}),
		Face: face,
		Dot:  fixed.P(x+2, y+2),
	}
	shadow.DrawString(safe)

	drawer := &font.Drawer{
		Dst:  dst,
		Src:  image.NewUniform(col),
		Face: face,
		Dot:  fixed.P(x, y),
	}
	drawer.DrawString(safe)
}

func RenderCustomCardPNG(cfg ImageCardConfig, vars CardTemplateVars) ([]byte, error) {
	if cfg.Width <= 0 {
		cfg.Width = 900
	}
	if cfg.Height <= 0 {
		cfg.Height = 340
	}
	canvas := image.NewNRGBA(image.Rect(0, 0, cfg.Width, cfg.Height))

	bgDrawn := false
	if cfg.BackgroundURL != "" {
		if bgImg, err := loadImageFromSource(context.Background(), cfg.BackgroundURL); err == nil {
			drawCover(canvas, bgImg)
			bgDrawn = true
		}
	}
	if !bgDrawn {
		drawGradientBG(canvas, cfg.BackgroundPreset)
	}

	if cfg.OverlayOpacity > 0 {
		ov := color.NRGBA{8, 12, 20, uint8(math.Round(cfg.OverlayOpacity * 255))}
		for y := 0; y < cfg.Height; y++ {
			for x := 0; x < cfg.Width; x++ {
				blendPixel(canvas, x, y, ov)
			}
		}
	}

	var avImg image.Image
	if vars.AvatarURL != "" {
		if img, err := loadImageFromSource(context.Background(), vars.AvatarURL); err == nil {
			avImg = img
		}
	}

	initial := vars.DisplayName
	if initial == "" {
		initial = vars.Username
	}
	if initial == "" {
		initial = "N"
	}
	drawAvatar(canvas, cfg.Avatar, avImg, initial, cfg.FontFamily)

	drawTextElement(canvas, cfg.Title, cfg.FontFamily, InterpolateCardText(cfg.Title.Text, vars))
	drawTextElement(canvas, cfg.Username, cfg.FontFamily, InterpolateCardText(cfg.Username.Text, vars))
	drawTextElement(canvas, cfg.Subtitle, cfg.FontFamily, InterpolateCardText(cfg.Subtitle.Text, vars))

	borderCol := parseHexColor(cfg.BorderColor, color.NRGBA{80, 158, 252, 255})
	applyRoundedBorder(canvas, 22, 6, borderCol)

	var buf bytes.Buffer
	if err := png.Encode(&buf, canvas); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}
