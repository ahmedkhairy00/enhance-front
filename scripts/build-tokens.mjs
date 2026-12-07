// Single source of truth: design-tokens.json -> CSS custom properties + TypeScript constants.
// Run: npm run tokens (also runs before start and build).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tokens = JSON.parse(readFileSync(resolve(root, 'design-tokens.json'), 'utf8'));

const kebab = (value) => value.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

const lines = ['/* GENERATED FILE - edit design-tokens.json and run `npm run tokens` */', ':root {'];

const walk = (node, path) => {
  for (const [key, value] of Object.entries(node)) {
    if (key.startsWith('$')) continue;
    const next = [...path, kebab(key)];
    if (value && typeof value === 'object') walk(value, next);
    else lines.push(`  --${next.join('-')}: ${value};`);
  }
};
walk(tokens, []);

for (const [name, step] of Object.entries(tokens.font.scale)) {
  lines.push(`  --font-${kebab(name)}: ${step.size};`);
  lines.push(`  --font-${kebab(name)}-line: ${step.lineHeight};`);
  lines.push(`  --font-${kebab(name)}-tracking: ${step.tracking};`);
}
lines.push('}');

// Themes override the semantic layer only, so a component never knows which theme it is in.
for (const [name, theme] of Object.entries(tokens.theme ?? {})) {
  lines.push('');
  lines.push(`[data-theme='${name}'] {`);
  const emit = (node, path) => {
    for (const [key, value] of Object.entries(node)) {
      const next = [...path, kebab(key)];
      if (value && typeof value === 'object') emit(value, next);
      else lines.push(`  --color-semantic-${next.join('-')}: ${value};`);
    }
  };
  emit(theme, []);
  lines.push('}');
}
lines.push('');
for (const [name, value] of Object.entries(tokens.breakpoint)) {
  lines.push(`@custom-media --bp-${name} (min-width: ${value});`);
}
mkdirSync(resolve(root, 'src/styles'), { recursive: true });
writeFileSync(resolve(root, 'src/styles/_tokens.css'), lines.join('\n') + '\n');

const ts = [
  '// GENERATED FILE - edit design-tokens.json and run `npm run tokens`',
  `export const tokens = ${JSON.stringify(tokens, null, 2)} as const;`,
  '',
  `export const breakpoints = ${JSON.stringify(tokens.breakpoint, null, 2)} as const;`,
  ''
];
mkdirSync(resolve(root, 'src/app/core'), { recursive: true });
writeFileSync(resolve(root, 'src/app/core/tokens.ts'), ts.join('\n'));
console.log(`tokens written: ${lines.length} css lines`);
