import { describe, expect, it } from 'vitest';
import { detectLanguage } from '../src/core/language';

describe('Detector bilingüe automático (ES/EN)', () => {
  it('detecta español puro', () => {
    expect(detectLanguage('Hola Nori, ¿puedes ayudarme a abrir un ticket de soporte?')).toBe('es');
    expect(detectLanguage('Tengo un problema con el servidor y necesito ayuda por favor')).toBe('es');
  });

  it('detecta inglés puro', () => {
    expect(detectLanguage("Hello Nori, can you help me open a support ticket please?")).toBe('en');
    expect(detectLanguage("My game is crashing and I don't know why this keeps happening")).toBe('en');
  });

  it('detecta el idioma predominante en español con palabras sueltas en inglés', () => {
    expect(detectLanguage('Hola, me salió un crash cuando instalé el modpack en mi server, ¿qué hago?')).toBe('es');
    expect(detectLanguage('Gracias por el feedback, voy a revisar ese issue mañana en la tarde')).toBe('es');
  });

  it('detecta el idioma predominante en inglés con palabras sueltas en español', () => {
    expect(detectLanguage('Hey Nori, gracias, can you check why my account cannot join the server right now?')).toBe('en');
    expect(detectLanguage('Hola! I would like to report a bug in the main lobby please')).toBe('en');
  });

  it('ignora URLs, menciones y emojis y usa idioma por defecto si queda vacío', () => {
    expect(detectLanguage('<@123456789> https://modrinth.com/mod/fabric-api <:wave:987>', 'es')).toBe('es');
    expect(detectLanguage('<@123456789> https://modrinth.com/mod/fabric-api', 'en')).toBe('en');
  });
});
