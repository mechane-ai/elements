import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

const root = resolve(import.meta.dirname, '../packages');

/** Notifications that arrive, and bars that grow as work goes on. */
const MOVES_BY_ITSELF = [
  'charts/src/matrix/status-matrix.tsx',
  'core/src/outcome-strip-cell.tsx',
  'feedback/src/run-progress-map.tsx',
  'feedback/src/toast.tsx',
];

await test('hover, press, selection, opening and closing have no transition', () => {
  const found = globSync('*/src/**/*.{ts,tsx,css}', { cwd: root }).filter((file) =>
    /^\s*['"]?transition(?:Property|Duration)?['"]?\s*:/m.test(readFileSync(resolve(root, file), 'utf8')),
  );

  assert.deepEqual(found.toSorted(), MOVES_BY_ITSELF);
});
