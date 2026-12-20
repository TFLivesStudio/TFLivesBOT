package core

import (
	"context"
	"sync"
	"testing"

	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
)

type memModuleStore struct {
	mu   sync.Mutex
	rows map[string]ModuleRow
}

func newMemModuleStore() *memModuleStore {
	return &memModuleStore{rows: make(map[string]ModuleRow)}
}

func (s *memModuleStore) ListModules(_ context.Context, guildID string) ([]ModuleRow, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var out []ModuleRow
	for k, v := range s.rows {
		if len(k) > len(guildID)+1 && k[:len(guildID)+1] == guildID+":" {
			out = append(out, v)
		}
	}
	return out, nil
}

func (s *memModuleStore) GetModule(_ context.Context, guildID, moduleKey string) (*ModuleRow, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	r, ok := s.rows[guildID+":"+moduleKey]
	if !ok {
		return nil, nil
	}
	return &r, nil
}

func (s *memModuleStore) UpsertModule(_ context.Context, guildID, moduleKey string, enabled bool, cfg map[string]any) (*ModuleRow, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	r := ModuleRow{ModuleKey: moduleKey, Enabled: enabled, Config: cloneMap(cfg)}
	s.rows[guildID+":"+moduleKey] = r
	return &r, nil
}

func TestModuleManager_AlwaysActiveLockAndConcurrency(t *testing.T) {
	store := newMemModuleStore()
	mm := NewModuleManager(store)
	mm.RegisterDefinition(ModuleDefinition{Key: config.ModuleRules, Name: "Rules", DefaultEnabled: true, AlwaysActive: true})
	mm.RegisterDefinition(ModuleDefinition{Key: config.ModuleWelcome, Name: "Welcome", DefaultEnabled: true, AlwaysActive: true})
	mm.RegisterDefinition(ModuleDefinition{Key: config.ModuleMusic, Name: "Music", DefaultEnabled: false})

	ctx := context.Background()
	gid := "111"

	// Attempt to disable always-active modules
	for _, k := range []config.ModuleKey{config.ModuleRules, config.ModuleWelcome} {
		enabled, _, err := mm.SetEnabled(ctx, gid, k, false)
		if err != nil {
			t.Fatalf("SetEnabled(%s) error: %v", k, err)
		}
		if !enabled || !mm.IsEnabled(ctx, gid, k) {
			t.Fatalf("always-active module %s must remain enabled", k)
		}
	}

	// Normal module toggles cleanly
	if mm.IsEnabled(ctx, gid, config.ModuleMusic) {
		t.Fatal("music should start disabled")
	}
	if en, _, err := mm.SetEnabled(ctx, gid, config.ModuleMusic, true); err != nil || !en {
		t.Fatalf("failed enabling music: %v", err)
	}

	// Concurrent reads/writes under race detector
	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(1)
		go func(n int) {
			defer wg.Done()
			_, _, _ = mm.SetEnabled(ctx, gid, config.ModuleMusic, n%2 == 0)
			_ = mm.IsEnabled(ctx, gid, config.ModuleRules)
			_, _, _ = mm.UpdateConfig(ctx, gid, config.ModuleMusic, map[string]any{"n": n})
			_, _ = mm.ListForGuild(ctx, gid)
		}(i)
	}
	wg.Wait()
}
