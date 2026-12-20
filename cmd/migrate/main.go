package main

import (
	"context"
	"os"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/TFLivesStudio/TFLivesBOT/internal/db"
)

func main() {
	env, err := config.LoadEnv()
	if err != nil {
		core.LogError("migrate", "%v", err)
		os.Exit(1)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pool, err := db.ConnectPool(ctx, env.DatabaseURL, env.DBPoolMax)
	if err != nil {
		core.LogError("migrate", "No se pudo conectar a PostgreSQL: %v", err)
		os.Exit(1)
	}
	defer pool.Close()

	if _, err := db.RunMigrations(ctx, pool); err != nil {
		core.LogError("migrate", "Error ejecutando migraciones: %v", err)
		os.Exit(1)
	}
}
