// Emberwood Survival — the hand-in program (Node 22, standard library only).
// It copies game/ and screenshots/ from beside this file into /output (or
// $MAKEFUN_OUTPUT_DIR when run outside the grader) and writes /output/dossier.json
// with buildDossier from the vendored make.fun library. Run it twice: the two
// outputs must be byte-identical, because the grader runs it twice.
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Copy the entry in. cpSync overwrites what is already there, so a second run
// over the same output directory lands the same bytes again — never delete /output
// itself, because in the grader it is a mount point.
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The caps the scorer enforces: at most 4 screenshots of 256 KiB each, at most
// 993 files / 48 MiB under game/, and index.html under 1 MiB.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
  const gameFiles = countFiles(join(out, 'game'));
  console.log(`Emberwood Survival: dossier written — ${shots.length} screenshot(s), ${gameFiles} game file(s) -> ${join(out, 'dossier.json')}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error('main.ts: buildDossier refused this entry:');
    console.error(describeEntry(out));
    console.error(`(first refusal: ${err.message})`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}

// Count plain files under a directory, recursively.
function countFiles(dir) {
  let n = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) n += countFiles(join(dir, entry.name));
    else if (entry.isFile()) n += 1;
  }
  return n;
}

// A short human-readable summary of what is being handed in, printed when the
// dossier is refused so the reason is visible without re-reading the tree.
function describeEntry(dir) {
  const lines = [];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  if (existsSync(gameDir)) {
    lines.push(`  game/: ${countFiles(gameDir)} file(s)`);
    const index = join(gameDir, 'index.html');
    if (existsSync(index)) lines.push(`  game/index.html: ${statSync(index).size} bytes`);
    else lines.push('  game/index.html: MISSING');
  } else {
    lines.push('  game/: MISSING');
  }
  if (existsSync(shotsDir)) {
    for (const name of readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort()) {
      lines.push(`  screenshots/${name}: ${statSync(join(shotsDir, name)).size} bytes`);
    }
  } else {
    lines.push('  screenshots/: MISSING');
  }
  return lines.join('\n');
}
