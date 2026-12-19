import type { SupportedLanguage } from '../../config/constants';
import type { EnvConfig } from '../../config/env';

export interface IAProviderInput {
  message: string;
  lang: SupportedLanguage;
  channelContext?: {
    label: string;
    description: string;
    customRules: string;
  } | null;
}

/**
 * Interfaz opcional para conectar un proveedor de IA externo en el futuro.
 * Por defecto permanece DESACTIVADA para que Nori funcione sin rate-limits ni APIs externas.
 */
export interface IAProvider {
  readonly name: string;
  readonly enabled: boolean;
  generate(input: IAProviderInput): Promise<string | null>;
}

export class NullIAProvider implements IAProvider {
  readonly name = 'none';
  readonly enabled = false;

  async generate(): Promise<string | null> {
    return null;
  }
}

export class OpenAICompatibleIAProvider implements IAProvider {
  readonly name = 'openai-compatible';
  readonly enabled: boolean;

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly model: string,
    enabled: boolean
  ) {
    this.enabled = Boolean(enabled && baseUrl && apiKey && model);
  }

  async generate(input: IAProviderInput): Promise<string | null> {
    if (!this.enabled) return null;
    try {
      const systemLines = [
        'Eres Nori, la mascota oficial de TFLives.',
        'Tono: ligeramente femenina, amigable, clara y servicial.',
        `Responde estrictamente en ${input.lang === 'en' ? 'inglés' : 'español'}.`
      ];
      if (input.channelContext?.description) {
        systemLines.push(`Contexto del canal (${input.channelContext.label}): ${input.channelContext.description}`);
      }
      if (input.channelContext?.customRules) {
        systemLines.push(`Reglas del canal: ${input.channelContext.customRules}`);
      }

      const url = `${this.baseUrl.replace(/\/+$/, '')}/chat/completions`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          model: this.model,
          messages: [
            { role: 'system', content: systemLines.join('\n') },
            { role: 'user', content: input.message.slice(0, 1200) }
          ],
          max_tokens: 250,
          temperature: 0.6
        }),
        signal: AbortSignal.timeout(8000)
      });

      if (!res.ok) return null;
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return data.choices?.[0]?.message?.content?.trim() || null;
    } catch {
      return null;
    }
  }
}

export function createIAProvider(env: EnvConfig): IAProvider {
  if (!env.AI_PROVIDER_ENABLED || !env.AI_API_BASE_URL || !env.AI_API_KEY || !env.AI_MODEL) {
    return new NullIAProvider();
  }
  return new OpenAICompatibleIAProvider(
    env.AI_API_BASE_URL,
    env.AI_API_KEY,
    env.AI_MODEL,
    env.AI_PROVIDER_ENABLED
  );
}
