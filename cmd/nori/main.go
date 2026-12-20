package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/app"
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/TFLivesStudio/TFLivesBOT/internal/db"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/assistant"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/automod"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/boost"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/extensions"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/levels"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/logs"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/moderation"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/music"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/roles"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/rules"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/tickets"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/voice"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/welcome"
	"github.com/TFLivesStudio/TFLivesBOT/internal/web"
	"github.com/bwmarrin/discordgo"
)

func allSlashCommands() []*discordgo.ApplicationCommand {
	var cmds []*discordgo.ApplicationCommand
	cmds = append(cmds, moderation.Commands()...)
	cmds = append(cmds, automod.Command())
	cmds = append(cmds, tickets.Commands()...)
	cmds = append(cmds, levels.Commands()...)
	cmds = append(cmds, rules.Command())
	cmds = append(cmds, welcome.Command())
	cmds = append(cmds, boost.Command())
	cmds = append(cmds, voice.Command())
	cmds = append(cmds, assistant.Command())
	cmds = append(cmds, roles.AutoroleCommand())
	cmds = append(cmds, roles.TempRoleCommand())
	cmds = append(cmds, music.Commands()...)
	return cmds
}

func registerModuleDefinitions(mm *core.ModuleManager) {
	mm.RegisterDefinition(moderation.Definition())
	mm.RegisterDefinition(automod.Definition())
	mm.RegisterDefinition(tickets.Definition())
	mm.RegisterDefinition(logs.Definition())
	mm.RegisterDefinition(levels.Definition())
	mm.RegisterDefinition(rules.Definition())
	mm.RegisterDefinition(welcome.Definition())
	mm.RegisterDefinition(boost.Definition())
	mm.RegisterDefinition(voice.Definition())
	mm.RegisterDefinition(assistant.Definition())
	mm.RegisterDefinition(roles.AutorolesDefinition())
	mm.RegisterDefinition(roles.TempRolesDefinition())
	mm.RegisterDefinition(music.Definition())
	for _, ext := range extensions.Definitions() {
		mm.RegisterDefinition(ext)
	}
}

func main() {
	startedAt := time.Now()
	env, err := config.LoadEnv()
	if err != nil {
		fmt.Fprintln(os.Stderr, err.Error())
		os.Exit(1)
	}
	core.SetLogLevel(env.LogLevel)
	core.LogInfo("boot", "Iniciando %s v%s (Go Edition)...", config.BotName, config.BotVersion)

	rootCtx, cancel := context.WithCancel(context.Background())
	defer cancel()

	// Conexión a PostgreSQL con pool acotado para 256 MB RAM
	pool, err := db.ConnectPool(rootCtx, env.DatabaseURL, env.DBPoolMax)
	if err != nil {
		core.LogError("db", "Error conectando a PostgreSQL: %v", err)
		os.Exit(1)
	}
	defer pool.Close()

	applied, err := db.RunMigrations(rootCtx, pool)
	if err != nil {
		core.LogError("db", "Error aplicando migraciones SQL: %v", err)
		os.Exit(1)
	}
	if len(applied) > 0 {
		core.LogInfo("db", "Migraciones aplicadas: %v", applied)
	} else {
		core.LogInfo("db", "Esquema de base de datos al día.")
	}

	repo := db.NewRepository(pool)
	mm := core.NewModuleManager(repo)
	registerModuleDefinitions(mm)

	if _, err := repo.EnsureGuildDefaults(rootCtx, env.DiscordGuildID, env.DefaultLanguage, mm.DefaultConfigsMap()); err != nil {
		core.LogError("db", "Error inicializando configuración por defecto del servidor: %v", err)
		os.Exit(1)
	}

	// Sesión ultra-ligera de Discord (caché mínima para ahorrar RAM)
	session, err := discordgo.New("Bot " + env.DiscordToken)
	if err != nil {
		core.LogError("discord", "Error creando sesión de Discord: %v", err)
		os.Exit(1)
	}
	session.Identify.Intents = discordgo.IntentsGuilds |
		discordgo.IntentsGuildMembers |
		discordgo.IntentsGuildBans |
		discordgo.IntentsGuildMessages |
		discordgo.IntentsGuildVoiceStates |
		discordgo.IntentMessageContent

	session.State.MaxMessageCount = 50
	session.State.TrackPresences = false
	session.State.TrackEmojis = false
	session.State.TrackChannels = true
	session.State.TrackRoles = true
	session.State.TrackMembers = true
	session.State.TrackVoice = true
	session.ShouldReconnectOnError = true
	session.ShouldRetryOnRateLimit = true

	appCtx := &app.Context{
		Env:       env,
		Session:   session,
		Repo:      repo,
		Modules:   mm,
		StartedAt: startedAt,
	}

	// Registrar listeners de módulos
	logs.Register(appCtx)
	automod.Register(appCtx)
	levels.Register(appCtx)
	welcome.Register(appCtx)
	boost.Register(appCtx)
	voice.Register(appCtx)
	assistant.Register(appCtx)
	roles.RegisterAutoroles(appCtx)
	roles.StartTempRoleSweeper(rootCtx, appCtx)

	// Router central de interacciones con recuperación de panics
	session.AddHandler(func(_ *discordgo.Session, i *discordgo.InteractionCreate) {
		defer func() {
			if rec := recover(); rec != nil {
				core.LogError("interaction", "Panic recuperado atendiendo interacción: %v", rec)
				appCtx.ReplyEphemeral(i, "Ocurrió un error inesperado procesando tu solicitud. Ya fue registrado.")
			}
		}()

		ctx, iCancel := context.WithTimeout(rootCtx, 25*time.Second)
		defer iCancel()

		switch i.Type {
		case discordgo.InteractionApplicationCommand:
			if moderation.HandleCommand(ctx, appCtx, i) {
				return
			}
			if automod.HandleCommand(ctx, appCtx, i) {
				return
			}
			if tickets.HandleCommand(ctx, appCtx, i) {
				return
			}
			if levels.HandleCommand(ctx, appCtx, i) {
				return
			}
			if rules.HandleCommand(ctx, appCtx, i) {
				return
			}
			if welcome.HandleCommand(ctx, appCtx, i) {
				return
			}
			if boost.HandleCommand(ctx, appCtx, i) {
				return
			}
			if voice.HandleCommand(ctx, appCtx, i) {
				return
			}
			if assistant.HandleCommand(ctx, appCtx, i) {
				return
			}
			if roles.HandleAutoroleCommand(ctx, appCtx, i) {
				return
			}
			if roles.HandleTempRoleCommand(ctx, appCtx, i) {
				return
			}
			if music.HandleCommand(ctx, appCtx, i) {
				return
			}

		case discordgo.InteractionMessageComponent, discordgo.InteractionModalSubmit:
			if tickets.HandleComponent(ctx, appCtx, i) {
				return
			}
			if voice.HandleComponent(ctx, appCtx, i) {
				return
			}
			if roles.HandleAutoroleComponent(ctx, appCtx, i) {
				return
			}
		}
	})

	session.AddHandler(func(s *discordgo.Session, _ *discordgo.Ready) {
		appCtx.SetReady(true)
		_ = s.UpdateGameStatus(0, "TFLives • /nori")
		core.LogInfo("discord", "Conectado como %s (%s)", s.State.User.Username, s.State.User.ID)

		go func() {
			cmds := allSlashCommands()
			registered, err := s.ApplicationCommandBulkOverwrite(s.State.User.ID, env.DiscordGuildID, cmds)
			if err != nil {
				core.LogWarn("discord", "No se pudieron registrar slash commands en guild %s: %v", env.DiscordGuildID, err)
				return
			}
			core.LogInfo("discord", "Slash commands registrados en el servidor: %d", len(registered))
		}()
	})

	// Arrancar servidor HTTP / Dashboard inmediatamente (para /health keep-alive)
	webServer := web.NewServer(env, &web.AppBackend{App: appCtx})
	httpSrv := &http.Server{
		Addr:              fmt.Sprintf(":%d", env.Port),
		Handler:           webServer.Handler(),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       20 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	go func() {
		core.LogInfo("web", "Dashboard y /health escuchando en http://0.0.0.0:%d", env.Port)
		if err := httpSrv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			core.LogError("web", "Error en servidor HTTP: %v", err)
			os.Exit(1)
		}
	}()

	// Conectar a Discord con reintentos seguros
	err = core.WithRetry(rootCtx, core.RetryOptions{
		Retries:   4,
		BaseDelay: 2 * time.Second,
		Scope:     "discord",
	}, func() error {
		return session.Open()
	})
	if err != nil {
		core.LogError("discord", "No se pudo conectar a Discord tras reintentos: %v", err)
		os.Exit(1)
	}

	// Esperar señal de apagado limpio
	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
	sig := <-sigCh
	core.LogInfo("boot", "Señal recibida (%s). Apagando Nori limpiamente...", sig)

	appCtx.SetReady(false)
	cancel()

	shutCtx, shutCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutCancel()
	_ = httpSrv.Shutdown(shutCtx)
	_ = session.Close()
	core.LogInfo("boot", "Nori v%s cerrado correctamente.", config.BotVersion)
}
