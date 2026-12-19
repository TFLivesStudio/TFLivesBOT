import { stripAccents } from '../../core/language';

export interface AutomodConfig {
  blockInvites: boolean;
  blockLinks: boolean;
  spamMaxMessages: number;
  spamWindowMs: number;
  compromisedChannelsThreshold: number;
  compromisedWindowMs: number;
  maxMentions: number;
  bannedWords: string[];
  compromisedAction: 'timeout' | 'softban' | 'none';
}

export const DEFAULT_AUTOMOD_CONFIG: AutomodConfig = {
  blockInvites: true,
  blockLinks: true,
  spamMaxMessages: 5,
  spamWindowMs: 5000,
  compromisedChannelsThreshold: 3,
  compromisedWindowMs: 30000,
  maxMentions: 5,
  bannedWords: [],
  compromisedAction: 'timeout'
};

export type AutomodViolationType =
  | 'invite'
  | 'link'
  | 'spam'
  | 'compromised_spam'
  | 'mass_mention'
  | 'banned_word';

export interface AutomodViolation {
  type: AutomodViolationType;
  detail: string;
}

export interface AutomodEvaluation {
  violated: boolean;
  violations: AutomodViolation[];
  suspectedCompromised: boolean;
}

interface TrackedMessage {
  ts: number;
  channelId: string;
  normalizedContent: string;
  hasLink: boolean;
}

export class SpamTracker {
  private readonly records = new Map<string, TrackedMessage[]>();
  private readonly maxUsers: number;

  constructor(maxUsers = 500) {
    this.maxUsers = maxUsers;
  }

  recordAndInspect(
    key: string,
    msg: TrackedMessage,
    spamWindowMs: number,
    compromisedWindowMs: number
  ): { recentCount: number; distinctChannelsWithLinkOrDup: number } {
    if (this.records.size >= this.maxUsers && !this.records.has(key)) {
      const oldestKey = this.records.keys().next().value;
      if (oldestKey) this.records.delete(oldestKey);
    }

    const keepWindow = Math.max(spamWindowMs, compromisedWindowMs);
    const list = (this.records.get(key) ?? []).filter((entry) => msg.ts - entry.ts <= keepWindow);
    list.push(msg);
    this.records.set(key, list);

    const recentCount = list.filter((entry) => msg.ts - entry.ts <= spamWindowMs).length;

    const compList = list.filter((entry) => msg.ts - entry.ts <= compromisedWindowMs);
    const channels = new Set<string>();
    for (const entry of compList) {
      if (
        entry.hasLink ||
        (msg.normalizedContent.length >= 12 && entry.normalizedContent === msg.normalizedContent)
      ) {
        channels.add(entry.channelId);
      }
    }

    return {
      recentCount,
      distinctChannelsWithLinkOrDup: channels.size
    };
  }

  clear(): void {
    this.records.clear();
  }
}

const INVITE_REGEX = /(?:https?:\/\/)?(?:www\.)?(?:discord\.(?:gg|io|me|li)|discordapp\.com\/invite|discord\.com\/invite)\/[\w-]+/i;
const URL_REGEX = /https?:\/\/[^\s<>()]+/gi;

export function normalizeDomain(raw: string): string {
  let cleaned = raw.trim().toLowerCase();
  cleaned = cleaned.replace(/^https?:\/\//, '');
  cleaned = cleaned.split(/[/?#]/)[0] ?? '';
  cleaned = cleaned.replace(/:\d+$/, '');
  cleaned = cleaned.replace(/^www\./, '');
  cleaned = cleaned.replace(/\.+$/, '');
  return cleaned;
}

/**
 * Coincidencia exacta o subdominio legítimo:
 * - `modrinth.com` -> permitido para `modrinth.com`
 * - `docs.modrinth.com` -> permitido para `modrinth.com`
 * - `evil-modrinth.com` -> RECHAZADO
 */
export function isDomainWhitelisted(hostnameOrUrl: string, whitelist: string[]): boolean {
  const host = normalizeDomain(hostnameOrUrl);
  if (!host) return false;
  return whitelist.some((entry) => {
    const allowed = normalizeDomain(entry);
    if (!allowed) return false;
    return host === allowed || host.endsWith(`.${allowed}`);
  });
}

export function extractUrls(content: string): string[] {
  const matches = content.match(URL_REGEX);
  return matches ? matches.map((u) => u.replace(/[.,;!?)]+$/, '')) : [];
}

export function containsDiscordInvite(content: string): boolean {
  return INVITE_REGEX.test(content);
}

export interface EvaluateAutomodInput {
  guildId: string;
  userId: string;
  channelId: string;
  content: string;
  mentionCount: number;
  now?: number;
}

export function evaluateAutomod(
  input: EvaluateAutomodInput,
  config: AutomodConfig,
  whitelist: string[],
  tracker: SpamTracker
): AutomodEvaluation {
  const violations: AutomodViolation[] = [];
  const now = input.now ?? Date.now();
  const content = input.content ?? '';
  const urls = extractUrls(content);
  const hasInvite = containsDiscordInvite(content);

  if (config.blockInvites && hasInvite) {
    violations.push({
      type: 'invite',
      detail: 'Invitación de Discord no permitida'
    });
  }

  if (config.blockLinks && urls.length > 0) {
    const blockedHosts: string[] = [];
    for (const rawUrl of urls) {
      try {
        const parsed = new URL(rawUrl);
        if (!isDomainWhitelisted(parsed.hostname, whitelist)) {
          blockedHosts.push(normalizeDomain(parsed.hostname));
        }
      } catch {
        blockedHosts.push(rawUrl.slice(0, 60));
      }
    }
    if (blockedHosts.length > 0) {
      violations.push({
        type: 'link',
        detail: `Enlace bloqueado (${[...new Set(blockedHosts)].join(', ')})`
      });
    }
  }

  if (config.maxMentions > 0 && input.mentionCount > config.maxMentions) {
    violations.push({
      type: 'mass_mention',
      detail: `Menciones masivas (${input.mentionCount} > ${config.maxMentions})`
    });
  }

  if (config.bannedWords.length > 0 && content.length > 0) {
    const normalized = stripAccents(content);
    for (const word of config.bannedWords) {
      const target = stripAccents(word.trim());
      if (!target) continue;
      const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
      if (regex.test(normalized)) {
        violations.push({
          type: 'banned_word',
          detail: `Palabra prohibida detectada (${word})`
        });
        break;
      }
    }
  }

  const stats = tracker.recordAndInspect(
    `${input.guildId}:${input.userId}`,
    {
      ts: now,
      channelId: input.channelId,
      normalizedContent: content.trim().toLowerCase().replace(/\s+/g, ' '),
      hasLink: urls.length > 0 || hasInvite
    },
    config.spamWindowMs,
    config.compromisedWindowMs
  );

  let suspectedCompromised = false;
  if (stats.distinctChannelsWithLinkOrDup >= config.compromisedChannelsThreshold) {
    suspectedCompromised = true;
    violations.push({
      type: 'compromised_spam',
      detail: `Posible cuenta comprometida: spam/enlaces repetidos en ${stats.distinctChannelsWithLinkOrDup} canales`
    });
  } else if (stats.recentCount > config.spamMaxMessages) {
    violations.push({
      type: 'spam',
      detail: `Exceso de mensajes (${stats.recentCount} en ${Math.round(config.spamWindowMs / 1000)}s)`
    });
  }

  return {
    violated: violations.length > 0,
    violations,
    suspectedCompromised
  };
}
