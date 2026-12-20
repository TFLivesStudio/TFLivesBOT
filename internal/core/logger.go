package core

import (
	"fmt"
	"os"
	"sync"
	"time"
)

type logLevel int

const (
	levelDebug logLevel = 10
	levelInfo  logLevel = 20
	levelWarn  logLevel = 30
	levelError logLevel = 40
)

var (
	logMu        sync.RWMutex
	currentLevel = levelInfo
)

func SetLogLevel(name string) {
	logMu.Lock()
	defer logMu.Unlock()
	switch name {
	case "debug":
		currentLevel = levelDebug
	case "warn":
		currentLevel = levelWarn
	case "error":
		currentLevel = levelError
	default:
		currentLevel = levelInfo
	}
}

func emit(lvl logLevel, label, scope, msg string) {
	logMu.RLock()
	active := currentLevel
	logMu.RUnlock()
	if lvl < active {
		return
	}
	ts := time.Now().UTC().Format(time.RFC3339)
	line := fmt.Sprintf("[%s] [%s] [%s] %s\n", ts, label, scope, msg)
	if lvl >= levelWarn {
		_, _ = os.Stderr.WriteString(line)
	} else {
		_, _ = os.Stdout.WriteString(line)
	}
}

func LogDebug(scope, format string, args ...any) { emit(levelDebug, "DEBUG", scope, fmt.Sprintf(format, args...)) }
func LogInfo(scope, format string, args ...any)  { emit(levelInfo, "INFO", scope, fmt.Sprintf(format, args...)) }
func LogWarn(scope, format string, args ...any)  { emit(levelWarn, "WARN", scope, fmt.Sprintf(format, args...)) }
func LogError(scope, format string, args ...any) { emit(levelError, "ERROR", scope, fmt.Sprintf(format, args...)) }
