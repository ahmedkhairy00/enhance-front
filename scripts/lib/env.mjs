import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Credentials for the checks, read from a local file that git does not track.
 *
 * A check signs in to a real workspace, so it needs a real password. Writing that password into the scripts put
 * it in the repository; asking for an exported variable meant every run needed setup first. So: `.env.local` at
 * the repo root, git-ignored, copied once from `.env.example`. Nothing is defaulted - a check that cannot find its
 * password stops and says which variable it wanted.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

let loaded = false;

function loadFile() {
  if (loaded) return;
  loaded = true;
  let text;
  try {
    text = readFileSync(join(root, '.env.local'), 'utf8');
  } catch {
    return;
  }
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const at = trimmed.indexOf('=');
    if (at < 1) continue;
    const key = trimmed.slice(0, at).trim();
    let value = trimmed.slice(at + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    // A variable already exported wins, so a one-off run can still override the file.
    if (!process.env[key]) process.env[key] = value;
  }
}

/** The value of a required setting, or one line saying what is missing and where to put it. */
export function requireEnv(name) {
  loadFile();
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    console.error(`${name} is not set. Copy .env.example to .env.local at the repo root and fill it in.`);
    process.exit(1);
  }
  return value;
}
