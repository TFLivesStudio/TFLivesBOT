export interface TrackItem {
  url: string;
  title: string;
  requestedBy: string;
  addedAt: number;
}

export interface GuildQueueState {
  tracks: TrackItem[];
  current: TrackItem | null;
  paused: boolean;
}

export class GuildMusicQueue {
  private readonly queues = new Map<string, GuildQueueState>();

  private ensure(guildId: string): GuildQueueState {
    let state = this.queues.get(guildId);
    if (!state) {
      state = { tracks: [], current: null, paused: false };
      this.queues.set(guildId, state);
    }
    return state;
  }

  enqueue(guildId: string, track: TrackItem): { position: number; isFirst: boolean } {
    const state = this.ensure(guildId);
    if (!state.current) {
      state.current = track;
      state.paused = false;
      return { position: 0, isFirst: true };
    }
    state.tracks.push(track);
    return { position: state.tracks.length, isFirst: false };
  }

  skip(guildId: string): TrackItem | null {
    const state = this.ensure(guildId);
    const next = state.tracks.shift() ?? null;
    state.current = next;
    state.paused = false;
    return next;
  }

  pause(guildId: string): boolean {
    const state = this.ensure(guildId);
    if (!state.current || state.paused) return false;
    state.paused = true;
    return true;
  }

  resume(guildId: string): boolean {
    const state = this.ensure(guildId);
    if (!state.current || !state.paused) return false;
    state.paused = false;
    return true;
  }

  stop(guildId: string): void {
    this.queues.delete(guildId);
  }

  getState(guildId: string): GuildQueueState {
    const state = this.ensure(guildId);
    return {
      current: state.current,
      paused: state.paused,
      tracks: [...state.tracks]
    };
  }
}
