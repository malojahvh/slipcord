// <userData>/logs/app-YYYY-MM-DD.log, last 14 files are kept
import { app } from 'electron';
import { appendFileSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

let dir = '';

export function logsDir(): string {
  if (!dir) {
    dir = join(app.getPath('userData'), 'logs');
    mkdirSync(dir, { recursive: true });
    try {
      const files = readdirSync(dir).filter((f) => f.endsWith('.log')).sort();
      for (const f of files.slice(0, Math.max(0, files.length - 14))) unlinkSync(join(dir, f));
    } catch { /* ignore */ }
  }
  return dir;
}

function write(level: string, scope: string, msg: unknown) {
  const text = msg instanceof Error ? `${msg.message}\n${msg.stack ?? ''}` : typeof msg === 'string' ? msg : JSON.stringify(msg);
  const now = new Date();
  const line = `${now.toISOString()} [${level}] [${scope}] ${text}\n`;
  try {
    appendFileSync(join(logsDir(), `app-${now.toISOString().slice(0, 10)}.log`), line, 'utf8');
  } catch { /* disk unavailable */ }
  if (level === 'ERROR') console.error(line.trim()); else console.log(line.trim());
}

export const log = {
  info: (scope: string, msg: unknown) => write('INFO', scope, msg),
  warn: (scope: string, msg: unknown) => write('WARN', scope, msg),
  error: (scope: string, msg: unknown) => write('ERROR', scope, msg),
};
