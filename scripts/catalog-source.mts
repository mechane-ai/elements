import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseSync } from 'oxc-parser';
import { checkElementsPaths } from '../bin/mechane-elements-check.mjs';
import manifest from '../package.json' with { type: 'json' };

const root = join(import.meta.dirname, '..');

export function checkRecipes(): void {
  const report = checkElementsPaths(['recipes'], { cwd: root });
  assert.equal(
    report.errors.length,
    0,
    `Recipes failed mechane-elements-check:\n${report.errors.map((err) => `${err.file}:${err.line} ${err.rule}: ${err.message}`).join('\n')}`,
  );
  assert.deepEqual(report.unsafeRefs, [], 'Recipes must not use /unsafe');
  console.log(`mechane-elements-check: passed (${report.fileCount} recipe files)`);
}

if (import.meta.main) checkRecipes();

const NON_BROWSER_EXPORT_KEYS: ReadonlySet<string> = new Set([
  './check',
  './catalog',
  './extend/stylex-rules.json',
  './extend/base.css',
  './styles.css',
  './catalog.json',
]);

type Declaration = { readonly kind: 'value' | 'type'; readonly declaration: string };

export function readSource(path: string): string {
  return readFileSync(join(root, path), 'utf8');
}

export function parseSource(path: string) {
  const source = readSource(path);
  const parsed = parseSync(path, source);
  assert.deepEqual(parsed.errors, [], `Parse ${path} for the elements catalog`);
  return { source, parsed };
}

function isBrowserComponentExport(entry: readonly [string, unknown]): entry is readonly [string, string] {
  const [key, target] = entry;

  if (typeof target !== 'string') {
    return false;
  }

  if (NON_BROWSER_EXPORT_KEYS.has(key) || key.endsWith('.stylex') || key.endsWith('.json') || key.endsWith('.css')) {
    return false;
  }

  return /\.tsx?$/.test(target);
}

export function publicEntries() {
  const entries: Record<string, Record<string, Declaration>> = {};
  const publicModules = Object.entries(manifest.exports).filter(isBrowserComponentExport);
  for (const [key, source] of publicModules) {
    const specifier = `${manifest.name}${key.slice(1)}`;
    const { parsed } = parseSource(source);
    const members: Record<string, Declaration> = {};
    for (const block of parsed.module.staticExports) {
      for (const entry of block.entries) {
        const name = entry.exportName.name;
        assert.ok(name !== null, `Name the public exports of ${specifier}`);
        const target = entry.moduleRequest?.value;
        const local = target?.startsWith('.') === true ? join(dirname(source), target) : source;
        const declaration = join('dist', local.replace(/\.tsx?$/, '.d.ts'));
        members[name] = { kind: entry.isType ? 'type' : 'value', declaration };
      }
    }
    entries[specifier] = members;
  }
  return entries;
}
