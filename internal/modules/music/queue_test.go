package music

import (
	"fmt"
	"sync"
	"testing"
)

func TestGuildMusicQueue_LifecycleAndRaceSafety(t *testing.T) {
	q := NewGuildMusicQueue()
	if cur, _, up := q.Snapshot(); cur != nil || len(up) != 0 {
		t.Fatal("expected empty queue")
	}
	if p := q.Enqueue(Track{Title: "Song 1", RequestedBy: "a"}); p != 0 {
		t.Fatalf("first track should play immediately (pos 0), got %d", p)
	}
	if p := q.Enqueue(Track{Title: "Song 2", RequestedBy: "b"}); p != 1 {
		t.Fatalf("second track should be queued at 1, got %d", p)
	}
	if !q.SetPaused(true) {
		t.Fatal("expected pause to succeed")
	}
	_, paused, up := q.Snapshot()
	if !paused || len(up) != 1 {
		t.Fatalf("unexpected snapshot: paused=%v upcoming=%d", paused, len(up))
	}
	prev, next := q.Skip()
	if prev == nil || prev.Title != "Song 1" || next == nil || next.Title != "Song 2" {
		t.Fatalf("unexpected skip result: prev=%v next=%v", prev, next)
	}
	q.Stop()
	if cur, _, up := q.Snapshot(); cur != nil || len(up) != 0 {
		t.Fatal("stop should clear queue")
	}

	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			q.Enqueue(Track{Title: fmt.Sprintf("T%d", id)})
			q.Snapshot()
			q.SetPaused(id%2 == 0)
			if id%3 == 0 {
				q.Skip()
			}
		}(i)
	}
	wg.Wait()
}
