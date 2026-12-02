// Petal Rush GP hand-in program (Node 22, standard library only).
//
// The game is the static site in game/ beside this file. This program
// copies game/ and screenshots/ into the output directory and writes
// dossier.json there with the vendored make.fun library, which is the
// summary the judge reads. Outside the grader, MAKEFUN_OUTPUT_DIR stands
// in for the output directory:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Serve the game locally with `node serve.ts`, then open the printed
// address in a desktop browser.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: only the text cap shapes the dossier bytes; the rest
// refuse an entry the scorer would refuse anyway (too many screenshots,
// an oversized game tree, an over-long path).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(describeRefusal(outputDir, error));
  process.exitCode = 1;
}

/**
 * A short, concrete refusal report for local runs: what the dossier
 * builder objected to, plus the counts a maker can act on (screenshot
 * files with their sizes, game file count). The grader keeps a run's
 * output from the entrant, so this is read locally before submitting.
 */
function describeRefusal(dir: string, error: Error): string {
  const lines = [`main.ts: no dossier.json written: ${error.message}`];
  const shotsDir = join(dir, 'screenshots');
  if (existsSync(shotsDir)) {
    const shots = readdirSync(shotsDir)
      .filter((name) => !name.startsWith('.'))
      .sort()
      .map((name) => `${name} (${statSync(join(shotsDir, name)).size} bytes)`);
    lines.push(`  screenshots/: ${shots.length === 0 ? 'empty' : shots.join(', ')}`);
  } else {
    lines.push('  screenshots/: missing');
  }
  const gameDir = join(dir, 'game');
  if (existsSync(gameDir)) {
    let files = 0;
    let bytes = 0;
    const walk = (current: string): void => {
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        const path = join(current, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (entry.isFile()) {
          files += 1;
          bytes += statSync(path).size;
        }
      }
    };
    walk(gameDir);
    lines.push(`  game/: ${files} files, ${bytes} bytes, index.html ${existsSync(join(gameDir, 'index.html')) ? 'present' : 'MISSING'}`);
  } else {
    lines.push('  game/: missing');
  }
  return lines.join('\n');
}
