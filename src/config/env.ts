import dotenv from 'dotenv';
import { z } from 'zod';

const booleanString = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((val) => {
    if (typeof val === 'boolean') return val;
    if (!val) return false;
    return ['1', 'true', 'yes', 'on'].includes(val.trim().toLowerCase());
  });

export const envSchema = z.object({
  DISCORD_TOKEN: z.string().min(10, 'DISCORD_TOKEN es obligatorio'),
  DISCORD_CLIENT_ID: z.string().regex(/^\d{15,22}$/, 'DISCORD_CLIENT_ID debe ser un ID numérico válido de Discord'),
  DISCORD_CLIENT_SECRET: z.string().min(8, 'DISCORD_CLIENT_SECRET es obligatorio'),
  DISCORD_GUILD_ID: z.string().regex(/^\d{15,22}$/, 'DISCORD_GUILD_ID debe ser un ID numérico válido de Discord'),
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL es obligatorio')
    .refine(
      (v) => v.startsWith('postgres://') || v.startsWith('postgresql://'),
      'DATABASE_URL debe comenzar con postgresql:// o postgres://'
    ),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(25).default(5),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DASHBOARD_URL: z
    .string()
    .url('DASHBOARD_URL debe ser una URL válida (ej. http://localhost:3000)')
    .transform((url) => url.replace(/\/+$/, '')),
  SESSION_SECRET: z.string().min(16, 'SESSION_SECRET debe tener al menos 16 caracteres'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('production'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  DEFAULT_LANGUAGE: z.enum(['es', 'en']).default('es'),
  AI_PROVIDER_ENABLED: booleanString,
  AI_API_BASE_URL: z.string().optional().default(''),
  AI_API_KEY: z.string().optional().default(''),
  AI_MODEL: z.string().optional().default('')
});

export type EnvConfig = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv): EnvConfig {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'ENV'}: ${issue.message}`)
      .join('\n');
    throw new Error(
      `[Nori] Error de configuración en variables de entorno (.env):\n${details}\nRevisa .env.example y el README.md para configurarlas correctamente.`
    );
  }
  return result.data;
}

let cachedEnv: EnvConfig | null = null;

export function loadEnv(): EnvConfig {
  if (cachedEnv) return cachedEnv;
  dotenv.config();
  try {
    cachedEnv = parseEnv(process.env);
    return cachedEnv;
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
