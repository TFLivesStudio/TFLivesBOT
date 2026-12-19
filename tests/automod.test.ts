import { describe, expect, it } from 'vitest';
import {
  containsDiscordInvite,
  DEFAULT_AUTOMOD_CONFIG,
  evaluateAutomod,
  isDomainWhitelisted,
  SpamTracker
} from '../src/modules/automod/engine';
import {
  evaluateWarnEscalation,
  validateSevereSanction
} from '../src/modules/moderation/logic';

describe('Automod, whitelist de dominios y política estricta de moderación', () => {
  it('permite dominios exactos y subdominios legítimos, rechaza dominios falsificados', () => {
    const whitelist = ['modrinth.com'];
    expect(isDomainWhitelisted('modrinth.com', whitelist)).toBe(true);
    expect(isDomainWhitelisted('https://docs.modrinth.com/api', whitelist)).toBe(true);
    expect(isDomainWhitelisted('www.modrinth.com', whitelist)).toBe(true);
    expect(isDomainWhitelisted('evil-modrinth.com', whitelist)).toBe(false);
    expect(isDomainWhitelisted('modrinth.com.evil.xyz', whitelist)).toBe(false);
  });

  it('bloquea invitaciones de Discord y enlaces fuera de whitelist', () => {
    const tracker = new SpamTracker();
    expect(containsDiscordInvite('Únete a https://discord.gg/abc123')).toBe(true);

    const inviteRes = evaluateAutomod(
      {
        guildId: 'g1',
        userId: 'u1',
        channelId: 'c1',
        content: 'Entra aquí discord.gg/fake',
        mentionCount: 0,
        now: 1000
      },
      DEFAULT_AUTOMOD_CONFIG,
      ['modrinth.com'],
      tracker
    );
    expect(inviteRes.violated).toBe(true);
    expect(inviteRes.violations.some((v) => v.type === 'invite')).toBe(true);

    const allowedLink = evaluateAutomod(
      {
        guildId: 'g1',
        userId: 'u2',
        channelId: 'c1',
        content: 'Mira este mod: https://modrinth.com/mod/sodium',
        mentionCount: 0,
        now: 2000
      },
      DEFAULT_AUTOMOD_CONFIG,
      ['modrinth.com'],
      tracker
    );
    expect(allowedLink.violated).toBe(false);

    const blockedLink = evaluateAutomod(
      {
        guildId: 'g1',
        userId: 'u3',
        channelId: 'c1',
        content: 'Gratis aquí https://phishing-nitro.example/claim',
        mentionCount: 0,
        now: 3000
      },
      DEFAULT_AUTOMOD_CONFIG,
      ['modrinth.com'],
      tracker
    );
    expect(blockedLink.violated).toBe(true);
    expect(blockedLink.violations.some((v) => v.type === 'link')).toBe(true);
  });

  it('detecta menciones masivas y palabras prohibidas', () => {
    const tracker = new SpamTracker();
    const res = evaluateAutomod(
      {
        guildId: 'g1',
        userId: 'u4',
        channelId: 'c1',
        content: 'esto contiene palabrota prohibida',
        mentionCount: 8,
        now: 4000
      },
      { ...DEFAULT_AUTOMOD_CONFIG, bannedWords: ['palabrota'] },
      ['modrinth.com'],
      tracker
    );
    expect(res.violations.some((v) => v.type === 'mass_mention')).toBe(true);
    expect(res.violations.some((v) => v.type === 'banned_word')).toBe(true);
  });

  it('detecta spam flood y posible cuenta comprometida multi-canal', () => {
    const tracker = new SpamTracker();
    const config = { ...DEFAULT_AUTOMOD_CONFIG, blockLinks: false, spamMaxMessages: 3 };

    let last = evaluateAutomod(
      { guildId: 'g1', userId: 'u5', channelId: 'c1', content: 'free nitro https://scam.test', mentionCount: 0, now: 1000 },
      config,
      [],
      tracker
    );
    expect(last.suspectedCompromised).toBe(false);

    last = evaluateAutomod(
      { guildId: 'g1', userId: 'u5', channelId: 'c2', content: 'free nitro https://scam.test', mentionCount: 0, now: 2000 },
      config,
      [],
      tracker
    );
    expect(last.suspectedCompromised).toBe(false);

    last = evaluateAutomod(
      { guildId: 'g1', userId: 'u5', channelId: 'c3', content: 'free nitro https://scam.test', mentionCount: 0, now: 3000 },
      config,
      [],
      tracker
    );
    expect(last.violated).toBe(true);
    expect(last.suspectedCompromised).toBe(true);
    expect(last.violations.some((v) => v.type === 'compromised_spam')).toBe(true);
  });

  it('aplica escalado automático de warns a timeout', () => {
    expect(evaluateWarnEscalation(1)).toBeNull();
    expect(evaluateWarnEscalation(2)).toBeNull();
    expect(evaluateWarnEscalation(3)?.timeoutMs).toBe(60 * 60 * 1000);
    expect(evaluateWarnEscalation(4)).toBeNull();
    expect(evaluateWarnEscalation(5)?.timeoutMs).toBe(24 * 60 * 60 * 1000);
  });

  it('restringe kick, ban y softban exclusivamente a cuentas comprometidas con motivo obligatorio', () => {
    expect(validateSevereSanction('kick', { compromisedAccount: false, reason: 'Molestar en chat' }).allowed).toBe(false);
    expect(validateSevereSanction('ban', { compromisedAccount: false, reason: 'Discusión' }).allowed).toBe(false);
    expect(validateSevereSanction('softban', { compromisedAccount: false, reason: 'Spam leve' }).allowed).toBe(false);

    expect(validateSevereSanction('ban', { compromisedAccount: true, reason: '   ' }).allowed).toBe(false);
    expect(validateSevereSanction('ban', { compromisedAccount: true, reason: 'Phishing masivo en 4 canales' }).allowed).toBe(true);
    expect(validateSevereSanction('kick', { compromisedAccount: true, reason: 'Cuenta hackeada' }).allowed).toBe(true);
    expect(validateSevereSanction('softban', { compromisedAccount: true, reason: 'Limpieza de scam' }).allowed).toBe(true);
    expect(validateSevereSanction('warn', { reason: 'Advertencia normal' }).allowed).toBe(true);
  });
});
