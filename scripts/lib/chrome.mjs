/**
 * Finds the Chrome or Chromium binary the browser checks should drive.
 *
 * The checks used to spawn 'google-chrome', which only exists on Linux. On Windows and macOS every
 * gate failed before it started. Set CHROME_PATH to override the search.
 */
import { existsSync } from 'node:fs';

const candidates = () => [
  process.env.CHROME_PATH,
  process.env.CHROME_BIN,
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
].filter(Boolean);

export function chromeBinary() {
  for (const candidate of candidates()) {
    if (existsSync(candidate)) return candidate;
  }
  console.error('No Chrome or Chromium found. Install one, or set CHROME_PATH to its binary, for example:');
  console.error('  CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm run check:a11y');
  process.exit(1);
}
