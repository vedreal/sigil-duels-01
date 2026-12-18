// Sigil Duels hand-in program.
//
// The grader runs this file twice in a bare Node 22 container: the
// repository sits read-only beside it and only the output folder is
// writable. So the whole job here is a faithful copy: the playable
// game under game/, the four screenshots under screenshots/, and a
// dossier.json describing both, built by the kit library in vendor/.
// Nothing here reads the clock or rolls dice, so both runs write the
// exact same bytes.

import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps the bounty gate applies, passed through so a local run refuses
// exactly what the scorer would refuse.
const gateCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

function copyTreeIntoOutput(name: string): void {
  const destination = join(outputDir, name);
  rmSync(destination, { recursive: true, force: true });
  cpSync(join(repoRoot, name), destination, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyTreeIntoOutput('game');
copyTreeIntoOutput('screenshots');

const dossierBytes = buildDossier(outputDir, gateCaps);
writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);

console.log(`Sigil Duels handed in: game/, screenshots/ and dossier.json (${dossierBytes.length} bytes) in ${outputDir}`);
