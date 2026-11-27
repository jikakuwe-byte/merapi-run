// Merapi Run — the hand-in program (Node 22, standard library only).
//
// Why this file looks the way it does: the bounty asks for a program at the root
// that hands the game in. It copies this directory's game/ and screenshots/ to
// /output and writes /output/dossier.json, the summary the judge reads, with the
// vendored make.fun library — the same hand-in the kit's starter performs, written
// here for this game. The game itself lives under game/ as plain static files that
// open offline in desktop Chrome; nothing here builds or bundles it.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// Refuse a half-built hand-in rather than let the scorer find it: the page must
// exist, and the screenshots must be 3 or 4 whole images inside the scorer's cap.
import { readdirSync, statSync } from 'node:fs';
if (!existsSync(join(here, 'game', 'index.html'))) throw new Error('game/index.html is missing');
const shots = readdirSync(join(here, 'screenshots')).filter((f) => !f.startsWith('.'));
if (shots.length < 3 || shots.length > 4) throw new Error(`expected 3 or 4 screenshots, found ${shots.length}`);
for (const shot of shots) {
  if (statSync(join(here, 'screenshots', shot)).size > 262144) throw new Error(`screenshot ${shot} is over 256 KiB`);
}

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes;
// the others refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files, in all, or a
// path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap,
// its screenshots/ and dossier.json).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
