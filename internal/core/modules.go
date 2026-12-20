package core

import (
	"context"
	"maps"
	"sync"

	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
)

type ModuleDefinition struct {
	Key            config.ModuleKey
	Name           string
	Description    string
	DefaultEnabled bool
	AlwaysActive   bool
	DefaultConfig  map[string]any
}

type ModuleRow struct {
	ModuleKey string
	Enabled   bool
	Config    map[string]any
}

type ModuleStore interface {
	ListModules(ctx context.Context, guildID string) ([]ModuleRow, error)
	GetModule(ctx context.Context, guildID, moduleKey string) (*ModuleRow, error)
	UpsertModule(ctx context.Context, guildID, moduleKey string, enabled bool, cfg map[string]any) (*ModuleRow, error)
}

type ModuleInfo struct {
	Key            config.ModuleKey `json:"key"`
	Name           string           `json:"name"`
	Description    string           `json:"description"`
	Enabled        bool             `json:"enabled"`
	DefaultEnabled bool             `json:"defaultEnabled"`
	AlwaysActive   bool             `json:"alwaysActive"`
	Config         map[string]any   `json:"config"`
}

type cachedModule struct {
	enabled bool
	config  map[string]any
}

type ModuleManager struct {
	store StoreAdapter
	mu    sync.RWMutex
	order []config.ModuleKey
	defs  map[config.ModuleKey]ModuleDefinition
	cache map[string]cachedModule
}

type StoreAdapter = ModuleStore

func NewModuleManager(store ModuleStore) *ModuleManager {
	return &ModuleManager{
		store: store,
		defs:  make(map[config.ModuleKey]ModuleDefinition),
		cache: make(map[string]cachedModule),
	}
}

func (m *ModuleManager) RegisterDefinition(def ModuleDefinition) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, exists := m.defs[def.Key]; !exists {
		m.order = append(m.order, def.Key)
	}
	if def.DefaultConfig == nil {
		def.DefaultConfig = map[string]any{}
	}
	m.defs[def.Key] = def
}

func (m *ModuleManager) GetDefinition(key config.ModuleKey) (ModuleDefinition, bool) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	def, ok := m.defs[key]
	return def, ok
}

func (m *ModuleManager) IsAlwaysActive(key config.ModuleKey) bool {
	if config.AlwaysActiveModules[key] {
		return true
	}
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.defs[key].AlwaysActive
}

func (m *ModuleManager) DefaultConfigsMap() map[config.ModuleKey]map[string]any {
	m.mu.RLock()
	defer m.mu.RUnlock()
	out := make(map[config.ModuleKey]map[string]any, len(m.defs))
	for k, d := range m.defs {
		out[k] = cloneMap(d.DefaultConfig)
	}
	return out
}

func cacheKey(guildID string, key config.ModuleKey) string {
	return guildID + ":" + string(key)
}

func cloneMap(src map[string]any) map[string]any {
	out := make(map[string]any, len(src))
	maps.Copy(out, src)
	return out
}

func mergeMaps(base, overlay map[string]any) map[string]any {
	out := cloneMap(base)
	maps.Copy(out, overlay)
	return out
}

func (m *ModuleManager) loadState(ctx context.Context, guildID string, key config.ModuleKey) (cachedModule, error) {
	ck := cacheKey(guildID, key)
	m.mu.RLock()
	if cached, ok := m.cache[ck]; ok {
		m.mu.RUnlock()
		if m.IsAlwaysActive(key) {
			cached.enabled = true
		}
		cached.config = cloneMap(cached.config)
		return cached, nil
	}
	def := m.defs[key]
	m.mu.RUnlock()

	row, err := m.store.GetModule(ctx, guildID, string(key))
	if err != nil {
		return cachedModule{}, err
	}

	state := cachedModule{
		enabled: def.DefaultEnabled,
		config:  cloneMap(def.DefaultConfig),
	}
	if row != nil {
		state.enabled = row.Enabled
		state.config = mergeMaps(def.DefaultConfig, row.Config)
	}
	if m.IsAlwaysActive(key) {
		state.enabled = true
	}

	m.mu.Lock()
	m.cache[ck] = cachedModule{enabled: state.enabled, config: cloneMap(state.config)}
	m.mu.Unlock()
	return state, nil
}

func (m *ModuleManager) IsEnabled(ctx context.Context, guildID string, key config.ModuleKey) bool {
	if m.IsAlwaysActive(key) {
		return true
	}
	state, err := m.loadState(ctx, guildID, key)
	if err != nil {
		LogWarn("modules", "Error leyendo estado de %s: %v", key, err)
		def, _ := m.GetDefinition(key)
		return def.DefaultEnabled
	}
	return state.enabled
}

func (m *ModuleManager) GetConfig(ctx context.Context, guildID string, key config.ModuleKey) map[string]any {
	state, err := m.loadState(ctx, guildID, key)
	if err != nil {
		LogWarn("modules", "Error leyendo config de %s: %v", key, err)
		def, _ := m.GetDefinition(key)
		return cloneMap(def.DefaultConfig)
	}
	return state.config
}

func (m *ModuleManager) SetEnabled(ctx context.Context, guildID string, key config.ModuleKey, enabled bool) (bool, map[string]any, error) {
	enforced := enabled
	if m.IsAlwaysActive(key) {
		enforced = true
	}
	current, err := m.loadState(ctx, guildID, key)
	if err != nil {
		return false, nil, err
	}
	saved, err := m.store.UpsertModule(ctx, guildID, string(key), enforced, current.config)
	if err != nil {
		return false, nil, err
	}
	finalEnabled := saved.Enabled
	if m.IsAlwaysActive(key) {
		finalEnabled = true
	}
	m.mu.Lock()
	m.cache[cacheKey(guildID, key)] = cachedModule{enabled: finalEnabled, config: cloneMap(saved.Config)}
	m.mu.Unlock()
	return finalEnabled, cloneMap(saved.Config), nil
}

func (m *ModuleManager) UpdateConfig(ctx context.Context, guildID string, key config.ModuleKey, patch map[string]any) (bool, map[string]any, error) {
	current, err := m.loadState(ctx, guildID, key)
	if err != nil {
		return false, nil, err
	}
	merged := mergeMaps(current.config, patch)
	enforced := current.enabled
	if m.IsAlwaysActive(key) {
		enforced = true
	}
	saved, err := m.store.UpsertModule(ctx, guildID, string(key), enforced, merged)
	if err != nil {
		return false, nil, err
	}
	m.mu.Lock()
	m.cache[cacheKey(guildID, key)] = cachedModule{enabled: enforced, config: cloneMap(saved.Config)}
	m.mu.Unlock()
	return enforced, cloneMap(saved.Config), nil
}

func (m *ModuleManager) ListForGuild(ctx context.Context, guildID string) ([]ModuleInfo, error) {
	rows, err := m.store.ListModules(ctx, guildID)
	if err != nil {
		return nil, err
	}
	rowMap := make(map[string]ModuleRow, len(rows))
	for _, r := range rows {
		rowMap[r.ModuleKey] = r
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	list := make([]ModuleInfo, 0, len(m.order))
	for _, key := range m.order {
		def := m.defs[key]
		always := config.AlwaysActiveModules[key] || def.AlwaysActive
		enabled := def.DefaultEnabled
		cfg := cloneMap(def.DefaultConfig)
		if row, ok := rowMap[string(key)]; ok {
			enabled = row.Enabled
			cfg = mergeMaps(def.DefaultConfig, row.Config)
		}
		if always {
			enabled = true
		}
		m.cache[cacheKey(guildID, key)] = cachedModule{enabled: enabled, config: cloneMap(cfg)}
		list = append(list, ModuleInfo{
			Key:            def.Key,
			Name:           def.Name,
			Description:    def.Description,
			Enabled:        enabled,
			DefaultEnabled: def.DefaultEnabled,
			AlwaysActive:   always,
			Config:         cfg,
		})
	}
	return list, nil
}
