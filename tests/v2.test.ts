import { describe, expect, it } from 'vitest';
import {
  DEFAULT_JTC_USER_LIMIT,
  DEFAULT_RULES_MARKDOWN,
  DEFAULT_RULES_TITLE,
  NORI_COLOR
} from '../src/config/constants';
import {
  CARD_FONT_OPTIONS,
  CARD_LAYOUT_PRESETS,
  DEFAULT_BOOST_CARD_CONFIG,
  DEFAULT_WELCOME_CARD_CONFIG,
  interpolateCardText,
  renderCustomCardPng
} from '../src/core/cardRenderer';
import { generateNoriReply } from '../src/modules/assistant/engine';
import { safeEvaluateMath } from '../src/modules/assistant/skills';
import { buildRulesEmbeds, rulesModule, splitMarkdownForEmbeds } from '../src/modules/rules';
import { buildVoiceControlComponents, joinToCreateModule } from '../src/modules/voice';
import { welcomeModule } from '../src/modules/welcome';

describe('Nori v2 — Reglas manuales, tarjetas PNG, voz JTC y motor supercharged', () => {
  it('mantiene rules y welcome siempre activos', () => {
    expect(rulesModule.alwaysActive).toBe(true);
    expect(welcomeModule.alwaysActive).toBe(true);
  });

  it('divide correctamente las reglas oficiales de TFLives en embeds #509efc', () => {
    const chunks = splitMarkdownForEmbeds(DEFAULT_RULES_MARKDOWN);
    expect(chunks.length).toBeGreaterThanOrEqual(1);
    const embeds = buildRulesEmbeds(DEFAULT_RULES_TITLE, DEFAULT_RULES_MARKDOWN);
    expect(embeds[0].data.title).toBe(DEFAULT_RULES_TITLE);
    expect(embeds[0].data.color).toBe(NORI_COLOR);
  });

  it('renderiza tarjetas PNG válidas con fuentes multiplataforma y presets de diseño', async () => {
    expect(CARD_FONT_OPTIONS.length).toBeGreaterThanOrEqual(6);
    expect(Object.keys(CARD_LAYOUT_PRESETS)).toEqual(['classic-left', 'centered', 'compact-right']);

    const welcomePng = await renderCustomCardPng(
      { ...DEFAULT_WELCOME_CARD_CONFIG, fontFamily: 'elegante' },
      {
        username: 'jonathan',
        displayName: 'Jonathan',
        server: 'TFLives',
        memberCount: 250
      }
    );
    expect(welcomePng.subarray(0, 4).toString('hex')).toBe('89504e47');
    expect(welcomePng.length).toBeGreaterThan(2000);

    const boostPng = await renderCustomCardPng(
      {
        ...DEFAULT_BOOST_CARD_CONFIG,
        fontFamily: 'tech',
        avatar: { ...DEFAULT_BOOST_CARD_CONFIG.avatar, ...CARD_LAYOUT_PRESETS.centered.avatar },
        title: { ...DEFAULT_BOOST_CARD_CONFIG.title, ...CARD_LAYOUT_PRESETS.centered.title },
        username: { ...DEFAULT_BOOST_CARD_CONFIG.username, ...CARD_LAYOUT_PRESETS.centered.username },
        subtitle: { ...DEFAULT_BOOST_CARD_CONFIG.subtitle, ...CARD_LAYOUT_PRESETS.centered.subtitle }
      },
      {
        username: 'jonathan',
        displayName: 'Jonathan',
        server: 'TFLives',
        boostCount: 15,
        boostTier: 3
      }
    );
    expect(boostPng.subarray(0, 4).toString('hex')).toBe('89504e47');
    expect(boostPng.length).toBeGreaterThan(2000);

    expect(
      interpolateCardText('¡Hola {displayName}, eres #{memberCount} en {server}!', {
        username: 'j',
        displayName: 'Jonathan',
        server: 'TFLives',
        memberCount: 42
      })
    ).toBe('¡Hola Jonathan, eres #42 en TFLives!');
  });

  it('configura Join-to-Create con límite 5 por defecto y botones interactivos incluyendo Permitir', () => {
    expect(DEFAULT_JTC_USER_LIMIT).toBe(5);
    expect((joinToCreateModule.defaultConfig as { defaultUserLimit: number }).defaultUserLimit).toBe(5);

    const rows = buildVoiceControlComponents({ locked: false, hidden: false });
    const ids = rows.flatMap((r) => r.components.map((c) => (c.data as { custom_id?: string }).custom_id));
    expect(ids).toEqual([
      'voice:btn:limit',
      'voice:btn:rename',
      'voice:btn:togglelock',
      'voice:btn:togglehide',
      'voice:btn:permit',
      'voice:btn:kick',
      'voice:btn:transfer'
    ]);
  });

  it('ejecuta habilidades offline dinámicas (mates, dados, moneda, selector, hora y stats live)', async () => {
    expect(safeEvaluateMath('15 * 4 + 2')).toBe(62);
    expect(safeEvaluateMath('(10 + 5) * 2')).toBe(30);
    expect(safeEvaluateMath('10 / 0')).toBeNull();

    const math = await generateNoriReply({
      text: 'cuánto es 15 * 4 + 2?',
      channelId: 'skill-1',
      responses: [],
      rng: () => 0.1
    });
    expect(math.source).toBe('skill');
    expect(math.skillId).toBe('math');
    expect(math.reply).toContain('62');

    const coin = await generateNoriReply({
      text: 'flip a coin please',
      channelId: 'skill-2',
      responses: [],
      rng: () => 0.2
    });
    expect(coin.source).toBe('skill');
    expect(coin.skillId).toBe('coin_flip');
    expect(coin.reply).toContain('Heads');

    const dice = await generateNoriReply({
      text: 'tira 2d6',
      channelId: 'skill-3',
      responses: [],
      rng: () => 0.5
    });
    expect(dice.source).toBe('skill');
    expect(dice.skillId).toBe('dice');

    const choose = await generateNoriReply({
      text: 'elige entre pizza, tacos o sushi',
      channelId: 'skill-4',
      responses: [],
      rng: () => 0.4
    });
    expect(choose.source).toBe('skill');
    expect(choose.skillId).toBe('chooser');
    expect(choose.reply).toContain('tacos');

    const time = await generateNoriReply({
      text: 'qué hora es?',
      channelId: 'skill-5',
      responses: []
    });
    expect(time.source).toBe('skill');
    expect(time.skillId).toBe('time_date');
    expect(time.reply).toContain('UTC');

    const stats = await generateNoriReply({
      text: 'cuántos miembros somos?',
      channelId: 'skill-6',
      responses: [],
      guildStats: { guildName: 'TFLives', memberCount: 321, boostCount: 14, boostTier: 3 }
    });
    expect(stats.source).toBe('skill');
    expect(stats.skillId).toBe('server_stats');
    expect(stats.reply).toContain('321');
  });

  it('tolera erratas (fuzzy), combina saludo + intención y responde sobre todas las reglas de TFLives', async () => {
    const typoTicket = await generateNoriReply({
      text: 'hola nori, como abro un tiket?',
      channelId: 'fuzzy-1',
      responses: [],
      rng: () => 0.1
    });
    expect(typoTicket.source).toBe('builtin');
    expect(typoTicket.matchedIntentId).toBe('ticket_help');
    expect(typoTicket.reply).toMatch(/^¡Hola!/);

    const nsfwRule = await generateNoriReply({
      text: 'hay canal nsfw aqui?',
      channelId: 'rule-1',
      responses: []
    });
    expect(nsfwRule.source).toBe('builtin');
    expect(nsfwRule.matchedIntentId).toBe('rules_nsfw_safety');

    const doxRule = await generateNoriReply({
      text: 'what happens with doxxing?',
      channelId: 'rule-2',
      responses: []
    });
    expect(doxRule.source).toBe('builtin');
    expect(doxRule.matchedIntentId).toBe('rules_doxxing_impersonation');
    expect(doxRule.lang).toBe('en');

    const voiceRule = await generateNoriReply({
      text: 'se puede usar soundboard o earrape en voz?',
      channelId: 'rule-3',
      responses: []
    });
    expect(voiceRule.source).toBe('builtin');
    expect(voiceRule.matchedIntentId).toBe('rules_voice_etiquette');

    const hackedRule = await generateNoriReply({
      text: 'what do you do with a compromised account?',
      channelId: 'rule-4',
      responses: []
    });
    expect(hackedRule.source).toBe('builtin');
    expect(hackedRule.matchedIntentId).toBe('rules_compromised_accounts');
  });
});
