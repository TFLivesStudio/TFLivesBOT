package web

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
)

const (
	sessionCookieName    = "nori_session"
	oauthStateCookieName = "nori_oauth_state"
	sessionMaxAge        = 7 * 24 * time.Hour
)

type SessionUser struct {
	ID         string `json:"id"`
	Username   string `json:"username"`
	GlobalName string `json:"globalName,omitempty"`
	Avatar     string `json:"avatar,omitempty"`
	Exp        int64  `json:"exp"`
}

func signToken(payload []byte, secret string) string {
	b64 := base64.RawURLEncoding.EncodeToString(payload)
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(b64))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return b64 + "." + sig
}

func verifyToken(token, secret string) ([]byte, bool) {
	parts := strings.Split(token, ".")
	if len(parts) != 2 {
		return nil, false
	}
	b64, sig := parts[0], parts[1]
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(b64))
	expected := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	if !hmac.Equal([]byte(sig), []byte(expected)) {
		return nil, false
	}
	raw, err := base64.RawURLEncoding.DecodeString(b64)
	if err != nil {
		return nil, false
	}
	return raw, true
}

func CreateSessionCookieValue(user SessionUser, secret string, now time.Time) string {
	if user.Exp == 0 {
		user.Exp = now.Add(sessionMaxAge).Unix()
	}
	raw, _ := json.Marshal(user)
	return signToken(raw, secret)
}

func ParseSessionCookieValue(value, secret string, now time.Time) (*SessionUser, bool) {
	raw, ok := verifyToken(value, secret)
	if !ok {
		return nil, false
	}
	var u SessionUser
	if err := json.Unmarshal(raw, &u); err != nil {
		return nil, false
	}
	if u.ID == "" || u.Exp <= now.Unix() {
		return nil, false
	}
	return &u, true
}

func (s *Server) isSecureCookie() bool {
	return strings.HasPrefix(strings.ToLower(s.env.DashboardURL), "https://")
}

func (s *Server) readSession(r *http.Request) *SessionUser {
	c, err := r.Cookie(sessionCookieName)
	if err != nil || c.Value == "" {
		return nil
	}
	u, ok := ParseSessionCookieValue(c.Value, s.env.SessionSecret, time.Now())
	if !ok {
		return nil
	}
	return u
}

func (s *Server) clearCookie(w http.ResponseWriter, name string) {
	http.SetCookie(w, &http.Cookie{
		Name:     name,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		Secure:   s.isSecureCookie(),
	})
}

func randomHex(nBytes int) (string, error) {
	b := make([]byte, nBytes)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func (s *Server) oauthRedirectURI() string {
	return strings.TrimRight(s.env.DashboardURL, "/") + "/auth/callback"
}

func (s *Server) handleAuthLogin(w http.ResponseWriter, r *http.Request) {
	state, err := randomHex(24)
	if err != nil {
		http.Error(w, "Error generando estado OAuth", http.StatusInternalServerError)
		return
	}
	http.SetCookie(w, &http.Cookie{
		Name:     oauthStateCookieName,
		Value:    state,
		Path:     "/",
		MaxAge:   300,
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		Secure:   s.isSecureCookie(),
	})
	q := url.Values{
		"client_id":     {s.env.DiscordClientID},
		"redirect_uri":  {s.oauthRedirectURI()},
		"response_type": {"code"},
		"scope":         {"identify"},
		"state":         {state},
	}
	http.Redirect(w, r, "https://discord.com/oauth2/authorize?"+q.Encode(), http.StatusFound)
}

func (s *Server) handleAuthCallback(w http.ResponseWriter, r *http.Request) {
	code := r.URL.Query().Get("code")
	state := r.URL.Query().Get("state")
	stateCookie, err := r.Cookie(oauthStateCookieName)
	s.clearCookie(w, oauthStateCookieName)

	if code == "" || state == "" || err != nil || !hmac.Equal([]byte(state), []byte(stateCookie.Value)) {
		http.Redirect(w, r, "/?error=oauth_state", http.StatusFound)
		return
	}

	user, err := exchangeDiscordOAuth(r.Context(), s.env, code, s.oauthRedirectURI())
	if err != nil {
		http.Redirect(w, r, "/?error=oauth_exchange", http.StatusFound)
		return
	}

	val := CreateSessionCookieValue(*user, s.env.SessionSecret, time.Now())
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    val,
		Path:     "/",
		MaxAge:   int(sessionMaxAge.Seconds()),
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		Secure:   s.isSecureCookie(),
	})
	http.Redirect(w, r, "/", http.StatusFound)
}

func (s *Server) handleAuthLogout(w http.ResponseWriter, _ *http.Request) {
	s.clearCookie(w, sessionCookieName)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func exchangeDiscordOAuth(ctx context.Context, env *config.EnvConfig, code, redirectURI string) (*SessionUser, error) {
	client := &http.Client{Timeout: 10 * time.Second}
	form := url.Values{
		"client_id":     {env.DiscordClientID},
		"client_secret": {env.DiscordClientSecret},
		"grant_type":    {"authorization_code"},
		"code":          {code},
		"redirect_uri":  {redirectURI},
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://discord.com/api/v10/oauth2/token", strings.NewReader(form.Encode()))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 1024))
		return nil, fmt.Errorf("oauth token status %d: %s", resp.StatusCode, string(body))
	}
	var tokenRes struct {
		AccessToken string `json:"access_token"`
		TokenType   string `json:"token_type"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&tokenRes); err != nil {
		return nil, err
	}
	if tokenRes.AccessToken == "" {
		return nil, fmt.Errorf("missing access_token")
	}

	userReq, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://discord.com/api/v10/users/@me", nil)
	if err != nil {
		return nil, err
	}
	userReq.Header.Set("Authorization", "Bearer "+tokenRes.AccessToken)
	uResp, err := client.Do(userReq)
	if err != nil {
		return nil, err
	}
	defer uResp.Body.Close()
	if uResp.StatusCode < 200 || uResp.StatusCode >= 300 {
		return nil, fmt.Errorf("discord /users/@me status %d", uResp.StatusCode)
	}
	var discordUser struct {
		ID         string `json:"id"`
		Username   string `json:"username"`
		GlobalName string `json:"global_name"`
		Avatar     string `json:"avatar"`
	}
	if err := json.NewDecoder(uResp.Body).Decode(&discordUser); err != nil {
		return nil, err
	}
	if discordUser.ID == "" {
		return nil, fmt.Errorf("missing discord user id")
	}
	return &SessionUser{
		ID:         discordUser.ID,
		Username:   discordUser.Username,
		GlobalName: discordUser.GlobalName,
		Avatar:     discordUser.Avatar,
	}, nil
}
