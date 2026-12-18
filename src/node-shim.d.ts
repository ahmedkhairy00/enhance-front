/**
 * The Node entry points the build-time config reads the committed page snapshot through.
 *
 * This project compiles with `types: []`, so Node's own declarations are not in scope, and adding them would change
 * what `setTimeout`, `fetch` and a dozen other names mean for every file in the app. The prerender needs to read one
 * directory of JSON files and nothing else, so that is all this declares. It is used by
 * `src/app/app.config.server.ts`, which runs in the prerender process and never in a browser.
 */
declare module 'node:fs' {
  export function existsSync(path: string): boolean;
  export function readdirSync(path: string): string[];
  export function readFileSync(path: string, encoding: 'utf8'): string;
}

declare const process: { cwd(): string };
