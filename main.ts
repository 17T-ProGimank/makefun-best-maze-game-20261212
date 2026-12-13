// LANTERNDEEP entrypoint (round 2): stage game/ and screenshots/ into the
// output directory and write the dossier the grader reads. Runs on Node's
// native TypeScript support with nothing to install.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || join(here, 'output');

// Competition caps for best-maze-game-20261212-1200.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function stage(name: string): void {
  const from = join(here, name);
  if (!existsSync(from)) throw new Error('missing ' + name + '/ next to main.ts');
  cpSync(from, join(outputDir, name), { recursive: true });
}

try {
  mkdirSync(outputDir, { recursive: true });
  stage('game');
  stage('screenshots');
  const dossier = buildDossier(here, CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log('LANTERNDEEP staged to ' + outputDir + ' (dossier ' + dossier.length + ' bytes)');
} catch (err) {
  if (err instanceof DossierError) {
    console.error('dossier refused' + (err.limit ? ' [' + err.limit + ']' : '') + ': ' + err.message);
  } else {
    console.error('staging failed: ' + (err instanceof Error ? err.message : String(err)));
  }
  process.exitCode = 1;
}
