import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const pairs = [
  ['src/db/migrations', 'dist/db/migrations'],
  ['src/web/public', 'dist/web/public']
];

for (const [src, dest] of pairs) {
  const srcPath = join(process.cwd(), src);
  const destPath = join(process.cwd(), dest);
  if (!existsSync(srcPath)) continue;
  mkdirSync(destPath, { recursive: true });
  cpSync(srcPath, destPath, { recursive: true });
  console.log(`[copy-assets] ${src} -> ${dest}`);
}
