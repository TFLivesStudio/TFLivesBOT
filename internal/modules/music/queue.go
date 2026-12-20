package music

import (
	"sync"
	"time"
)

type Track struct {
	Title       string
	URL         string
	RequestedBy string
	Duration    time.Duration
}

type GuildMusicQueue struct {
	mu      sync.Mutex
	tracks  []Track
	current *Track
	paused  bool
}

func NewGuildMusicQueue() *GuildMusicQueue {
	return &GuildMusicQueue{}
}

func (q *GuildMusicQueue) Enqueue(t Track) int {
	q.mu.Lock()
	defer q.mu.Unlock()
	if q.current == nil {
		cp := t
		q.current = &cp
		q.paused = false
		return 0
	}
	q.tracks = append(q.tracks, t)
	return len(q.tracks)
}

func (q *GuildMusicQueue) Skip() (*Track, *Track) {
	q.mu.Lock()
	defer q.mu.Unlock()
	prev := q.current
	if len(q.tracks) == 0 {
		q.current = nil
		q.paused = false
		return prev, nil
	}
	next := q.tracks[0]
	q.tracks = q.tracks[1:]
	q.current = &next
	q.paused = false
	return prev, &next
}

func (q *GuildMusicQueue) Stop() {
	q.mu.Lock()
	defer q.mu.Unlock()
	q.tracks = nil
	q.current = nil
	q.paused = false
}

func (q *GuildMusicQueue) SetPaused(p bool) bool {
	q.mu.Lock()
	defer q.mu.Unlock()
	if q.current == nil {
		return false
	}
	q.paused = p
	return true
}

func (q *GuildMusicQueue) Snapshot() (current *Track, paused bool, upcoming []Track) {
	q.mu.Lock()
	defer q.mu.Unlock()
	if q.current != nil {
		cp := *q.current
		current = &cp
	}
	paused = q.paused
	if len(q.tracks) > 0 {
		upcoming = make([]Track, len(q.tracks))
		copy(upcoming, q.tracks)
	}
	return current, paused, upcoming
}
