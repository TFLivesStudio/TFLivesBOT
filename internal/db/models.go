package db

import "time"

type GuildSettings struct {
	GuildID                string         `json:"guildId"`
	AdminRoleID            *string        `json:"adminRoleId"`
	TicketRoleID           *string        `json:"ticketRoleId"`
	GeneralLogChannelID    *string        `json:"generalLogChannelId"`
	TicketLogChannelID     *string        `json:"ticketLogChannelId"`
	WelcomeChannelID       *string        `json:"welcomeChannelId"`
	WelcomeMessageText     string         `json:"welcomeMessageText"`
	BoostChannelID         *string        `json:"boostChannelId"`
	RulesChannelID         *string        `json:"rulesChannelId"`
	RulesTitle             string         `json:"rulesTitle"`
	RulesMarkdown          string         `json:"rulesMarkdown"`
	WelcomeCardConfig      map[string]any `json:"welcomeCardConfig"`
	BoostCardConfig        map[string]any `json:"boostCardConfig"`
	LevelUpChannelID       *string        `json:"levelUpChannelId"`
	LevelUpMessagesEnabled bool           `json:"levelUpMessagesEnabled"`
	TicketCategoryID       *string        `json:"ticketCategoryId"`
	JTCChannelID           *string        `json:"jtcChannelId"`
	JTCCategoryID          *string        `json:"jtcCategoryId"`
	BoostMessageText       string         `json:"boostMessageText"`
	BoostEmbedTitle        string         `json:"boostEmbedTitle"`
	BoostEmbedDescription  string         `json:"boostEmbedDescription"`
	BoostUseEmbed          bool           `json:"boostUseEmbed"`
	DefaultLanguage        string         `json:"defaultLanguage"`
	UpdatedAt              time.Time      `json:"updatedAt"`
}

type ModerationCase struct {
	ID                 int       `json:"id"`
	GuildID            string    `json:"guildId"`
	CaseNumber         int       `json:"caseNumber"`
	TargetUserID       string    `json:"targetUserId"`
	ModeratorID        string    `json:"moderatorId"`
	Action             string    `json:"action"`
	Reason             string    `json:"reason"`
	CompromisedAccount bool      `json:"compromisedAccount"`
	DurationMs         *int64    `json:"durationMs"`
	Active             bool      `json:"active"`
	CreatedAt          time.Time `json:"createdAt"`
}

type TicketRecord struct {
	ID           int               `json:"id"`
	GuildID      string            `json:"guildId"`
	ChannelID    string            `json:"channelId"`
	TicketNumber int               `json:"ticketNumber"`
	CreatorID    string            `json:"creatorId"`
	Category     string            `json:"category"`
	Status       string            `json:"status"`
	ClaimedBy    *string           `json:"claimedBy"`
	ClosedBy     *string           `json:"closedBy"`
	CloseReason  *string           `json:"closeReason"`
	AddedUserIDs []string          `json:"addedUserIds"`
	FormData     map[string]string `json:"formData"`
	CreatedAt    time.Time         `json:"createdAt"`
	ClosedAt     *time.Time        `json:"closedAt"`
}

type UserLevel struct {
	GuildID     string    `json:"guildId"`
	UserID      string    `json:"userId"`
	XP          int       `json:"xp"`
	Level       int       `json:"level"`
	ReachedXPAt time.Time `json:"reachedXpAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

type LevelRoleReward struct {
	ID      int    `json:"id"`
	GuildID string `json:"guildId"`
	Level   int    `json:"level"`
	RoleID  string `json:"roleId"`
}

type AutoroleConfig struct {
	ID             int     `json:"id"`
	GuildID        string  `json:"guildId"`
	RoleID         string  `json:"roleId"`
	Kind           string  `json:"kind"`
	Label          string  `json:"label"`
	Emoji          *string `json:"emoji"`
	PanelMessageID *string `json:"panelMessageId"`
}

type TempRole struct {
	ID         int       `json:"id"`
	GuildID    string    `json:"guildId"`
	UserID     string    `json:"userId"`
	RoleID     string    `json:"roleId"`
	AssignedBy string    `json:"assignedBy"`
	Reason     string    `json:"reason"`
	ExpiresAt  time.Time `json:"expiresAt"`
	CreatedAt  time.Time `json:"createdAt"`
}

type TempVoiceChannel struct {
	ChannelID        string    `json:"channelId"`
	GuildID          string    `json:"guildId"`
	OwnerID          string    `json:"ownerId"`
	ControlMessageID *string   `json:"controlMessageId"`
	CreatedAt        time.Time `json:"createdAt"`
}

type NoriResponse struct {
	ID              int       `json:"id"`
	GuildID         string    `json:"guildId"`
	Category        string    `json:"category"`
	TriggerKeywords []string  `json:"triggerKeywords"`
	ChannelID       *string   `json:"channelId"`
	ResponseES      string    `json:"responseEs"`
	ResponseEN      string    `json:"responseEn"`
	Priority        int       `json:"priority"`
	Enabled         bool      `json:"enabled"`
	UpdatedAt       time.Time `json:"updatedAt"`
}

type ChannelContext struct {
	GuildID        string    `json:"guildId"`
	ChannelID      string    `json:"channelId"`
	Label          string    `json:"label"`
	Description    string    `json:"description"`
	CustomRules    string    `json:"customRules"`
	AllowAutoReply bool      `json:"allowAutoReply"`
	UpdatedAt      time.Time `json:"updatedAt"`
}
