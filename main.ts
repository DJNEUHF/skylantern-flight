// SKYLANTERN - main.ts
// Build entry point: copies the game and its screenshots into the
// output directory and writes the dossier the contest kit expects.
// Run with Node 22 (native TypeScript / ESM support).
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function copyIfPresent(name: string): void {
  const source = join(here, name);
  if (!existsSync(source)) {
    throw new Error(`Missing required directory: ${name}`);
  }
  cpSync(source, join(outputDir, name), { recursive: true });
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  copyIfPresent('game');
  copyIfPresent('screenshots');

  const dossier = buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outputDir, 'dossier.json'), dossier, 'utf8');
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
