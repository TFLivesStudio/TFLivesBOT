type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVELS: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40
};

let currentLevel: LogLevel = 'info';

export function setLogLevel(level: LogLevel): void {
  currentLevel = level;
}

function shouldLog(level: LogLevel): boolean {
  return LEVELS[level] >= LEVELS[currentLevel];
}

function formatMessage(level: LogLevel, scope: string, message: string): string {
  const ts = new Date().toISOString();
  return `[${ts}] [${level.toUpperCase()}] [${scope}] ${message}`;
}

export const logger = {
  debug(scope: string, message: string, meta?: unknown): void {
    if (!shouldLog('debug')) return;
    if (meta !== undefined) {
      console.debug(formatMessage('debug', scope, message), meta);
    } else {
      console.debug(formatMessage('debug', scope, message));
    }
  },
  info(scope: string, message: string, meta?: unknown): void {
    if (!shouldLog('info')) return;
    if (meta !== undefined) {
      console.info(formatMessage('info', scope, message), meta);
    } else {
      console.info(formatMessage('info', scope, message));
    }
  },
  warn(scope: string, message: string, meta?: unknown): void {
    if (!shouldLog('warn')) return;
    if (meta !== undefined) {
      console.warn(formatMessage('warn', scope, message), meta);
    } else {
      console.warn(formatMessage('warn', scope, message));
    }
  },
  error(scope: string, message: string, meta?: unknown): void {
    if (!shouldLog('error')) return;
    if (meta !== undefined) {
      console.error(formatMessage('error', scope, message), meta);
    } else {
      console.error(formatMessage('error', scope, message));
    }
  }
};
