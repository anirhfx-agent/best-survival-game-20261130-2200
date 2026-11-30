// Emberfall Isle — the entrypoint the grader runs (Node 22, standard library only).
// It hands the game in: it copies this repository's game/ and screenshots/
// beside it into the output directory and writes /output/dossier.json, the
// summary the judge reads, using the vendored make.fun library.
// The repository is mounted read-only at /bot when graded, so everything the
// program writes goes to MAKEFUN_OUTPUT_DIR (or /output by default), and
// nothing is read from anywhere but this repository. The run is deterministic:
// the same files always produce the same dossier bytes.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The repository's own directory: main.ts sits at its root.
const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function handIn(sourceName, targetName) {
  const source = join(repoDir, sourceName);
  const target = join(outputDir, targetName);
  if (!existsSync(source)) throw new Error(`missing ${sourceName}/ in the repository`);
  mkdirSync(target, { recursive: true });
  cpSync(source, target, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
handIn('game', 'game');
handIn('screenshots', 'screenshots');

// The scorer rebuilds the dossier with the same library and requires a byte
// for byte match, so these caps are the scorer's own (see the bounty rules):
// at most 4 screenshots of 256 KiB, game/ at most 993 entries / 48 MiB.
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
