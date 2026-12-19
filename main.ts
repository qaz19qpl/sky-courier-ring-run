// Hand-in program: copy the static game and its screenshots to the output
// directory and write the dossier the judge reads. Deterministic by design:
// the same repository always writes the same bytes.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync, chmodSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR || "/output";

mkdirSync(output, { recursive: true });
// Clear the contents, never the directory itself: the grader owns /output.
for (const entry of readdirSync(output)) {
  rmSync(join(output, entry), { recursive: true, force: true });
}

function copyTree(name: string): void {
  const from = join(root, name);
  if (!existsSync(from)) throw new Error(`missing ${name}/ in the repository`);
  cpSync(from, join(output, name), { recursive: true });
}

function makeReadable(dir: string): void {
  chmodSync(dir, 0o755);
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) makeReadable(path);
    else chmodSync(path, 0o644);
  }
}

copyTree("game");
copyTree("screenshots");

const dossier = buildDossier(output, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(output, "dossier.json"), dossier);
// Normalise modes on everything we wrote, but never chmod the output
// directory itself: the grader owns /output, so chmod on it is EPERM.
for (const entry of readdirSync(output, { withFileTypes: true })) {
  const path = join(output, entry.name);
  if (entry.isDirectory()) makeReadable(path);
  else chmodSync(path, 0o644);
}
console.log(`Sky Courier handed in: game, screenshots and dossier.json (${dossier.length} bytes) in ${output}`);
