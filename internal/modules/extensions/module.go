package extensions

import (
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
)

func Definitions() []core.ModuleDefinition {
	return []core.ModuleDefinition{
		{
			Key:            config.ModuleStreamAlerts,
			Name:           "Alertas de Streams (Próximamente)",
			Description:    "Base modular lista para conectar alertas de Twitch, YouTube y Kick. Desactivado por defecto.",
			DefaultEnabled: false,
			DefaultConfig: map[string]any{
				"channelId": "",
				"providers": []string{"twitch", "youtube", "kick"},
			},
		},
		{
			Key:            config.ModuleGameServerStatus,
			Name:           "Estado de Servidores de Juegos (Próximamente)",
			Description:    "Base modular lista para monitorear servidores de Minecraft, Rust, etc. Desactivado por defecto.",
			DefaultEnabled: false,
			DefaultConfig: map[string]any{
				"host":      "",
				"port":      25565,
				"channelId": "",
			},
		},
		{
			Key:            config.ModuleMinigames,
			Name:           "Minijuegos (Próximamente)",
			Description:    "Espacio reservado para minijuegos de comunidad integrados con niveles y XP. Desactivado por defecto.",
			DefaultEnabled: false,
			DefaultConfig:  map[string]any{},
		},
	}
}
