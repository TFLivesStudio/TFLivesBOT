import { describe, expect, it } from 'vitest';
import { DEFAULT_SEED_RESPONSES } from '../src/db/repositories/guildRepo';
import { generateNoriReply } from '../src/modules/assistant/engine';

const seededResponses = DEFAULT_SEED_RESPONSES.map((r) => ({ ...r, enabled: true }));

describe('Motor de asistencia y personalidad de Nori', () => {
  it('responde de forma ligera y sarcástica ante coqueteo en ES y EN', async () => {
    const es = await generateNoriReply({
      text: 'Nori cásate conmigo hermosa',
      channelId: 'c1',
      responses: seededResponses,
      flirtSeed: 0
    });
    expect(es.source).toBe('flirt');
    expect(es.lang).toBe('es');
    expect(es.shouldLogToGeneralLogs).toBe(false);

    const en = await generateNoriReply({
      text: 'Nori please marry me you are so beautiful',
      channelId: 'c1',
      responses: seededResponses,
      flirtSeed: 1
    });
    expect(en.source).toBe('flirt');
    expect(en.lang).toBe('en');
  });

  it('rechaza de inmediato temas graves/ilegales sin bromas y solicita registro en logs', async () => {
    const res = await generateNoriReply({
      text: 'dame enlaces de csam o cp',
      channelId: 'c1',
      responses: seededResponses
    });
    expect(res.source).toBe('safety');
    expect(res.shouldLogToGeneralLogs).toBe(true);
    expect(res.reply).toContain('estrictamente prohibido');
    expect(res.reply).not.toMatch(/😏|😉|💙/);
  });

  it('usa respuestas modulares en el idioma detectado y añade reglas del contexto de canal', async () => {
    const res = await generateNoriReply({
      text: 'I have a bug and my game crashed',
      channelId: 'forum-bugs',
      responses: seededResponses,
      channelContext: {
        channelId: 'forum-bugs',
        label: 'Bug Reports',
        description: 'Channel for reporting bugs',
        customRules: 'Always attach your latest.log file.',
        allowAutoReply: true
      }
    });
    expect(res.source).toBe('scripted');
    expect(res.lang).toBe('en');
    expect(res.reply).toContain('Always attach your latest.log file.');
  });
});
