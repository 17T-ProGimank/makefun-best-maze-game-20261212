// TOPIARY hand-in program (Node 22, standard library only).
//
// The game itself is the static site under game/ — plain HTML + ES modules,
// no build step, no network requests, playable offline in desktop Chrome.
// This program's only job is to hand it in: copy game/ and screenshots/ to
// the output directory and write dossier.json there with the kit's vendored
// buildDossier, which summarises the game for the judge.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally with:  node serve.ts   then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps, so a local run refuses exactly what the grader would:
// at most 4 screenshots of 256 KiB, a bounded game/ tree, bounded paths.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Fail loudly and early if the screenshots are not the 3–4 images the
// competition asks for — better here, with a clear message, than at grading.
const shotFiles = existsSync(join(here, 'screenshots'))
  ? readdirSync(join(here, 'screenshots')).filter((name) => /\.(png|jpe?g)$/i.test(name)).sort()
  : [];
if (shotFiles.length < 3 || shotFiles.length > 4) {
  console.error(`main.ts: screenshots/ holds ${shotFiles.length} images (${shotFiles.join(', ') || 'none'}); the competition wants 3 or 4.`);
  process.exit(1);
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`TOPIARY handed in: game/ + ${shotFiles.length} screenshots (${shotFiles.join(', ')}) + dossier.json -> ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
