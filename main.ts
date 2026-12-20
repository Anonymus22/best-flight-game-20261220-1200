// ASHFALL BOMBER hand-in: copy game/ and screenshots/ to the output
// directory and write dossier.json with the kit library.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// Caps from the bounty rules: 160 KiB dossier text, at most 4
// screenshots of at most 256 KiB each.
const TEXT_CAP_BYTES = 163840;
const SHOT_CAPS = { max: 4, max_bytes: 262144 };

const dossier = buildDossier(out, {
  text_max_bytes: TEXT_CAP_BYTES,
  screenshots: SHOT_CAPS,
});
writeFileSync(join(out, 'dossier.json'), dossier);
console.log('ASHFALL BOMBER handed in: game/, screenshots/, dossier.json -> ' + out);
