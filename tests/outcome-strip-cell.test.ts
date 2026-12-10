import { transformSync } from '@swc/core';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { checkElementsPaths } from '../bin/mechane-elements-check.mjs';
import type { OutcomeStripCellProps, OutcomeStripItem } from '../packages/charts/src/cells/index.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

const loaderHook = registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.tsx') || url.endsWith('.stylex.ts')) {
      const filename = fileURLToPath(url);
      const source = readFileSync(filename, 'utf8');
      const { code } = transformSync(source, {
        filename,
        jsc: {
          parser: { syntax: 'typescript', tsx: url.endsWith('.tsx') },
          transform: { react: { runtime: 'automatic' } },
          target: 'es2024',
        },
        module: { type: 'es6' },
      });

      return { format: 'module', source: code, shortCircuit: true };
    }

    if (url.includes('@stylexjs/stylex')) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export function create(obj) { return obj; }
          export function defineVars(obj) { return obj; }
          export function defineConsts(obj) { return obj; }
          export function createTheme(_vars, obj) { return obj; }
          export function props() { return {}; }
          export function keyframes() { return ''; }
          export function defaultMarker() { return {}; }
          export const when = {
            ancestor: (s) => s,
            descendant: (s) => s,
            siblingBefore: (s) => s,
            siblingAfter: (s) => s,
            anySibling: (s) => s,
          };
        `,
      };
    }

    return nextLoad(url, context);
  },
});

const { OutcomeStripCell } = await import('../packages/charts/src/cells/index.ts');

// Compile-time type contract check
const invalidItem: OutcomeStripItem = {
  id: 'bad',
  // @ts-expect-error OutcomeStripState rejects unknown states
  state: 'unknown',
};

export type OutcomeStripTypeContracts = readonly [typeof invalidItem, OutcomeStripCellProps];

await describe('OutcomeStripCell primitive', async () => {
  await test('renders inline aligned pips when categorical items length is <= 8', () => {
    const html = renderToStaticMarkup(
      createElement(OutcomeStripCell, {
        kind: 'categorical',
        items: [
          { id: '1', state: 'positive', shortLabel: 'W', label: 'Seed 1 Win' },
          { id: '2', state: 'negative', shortLabel: 'L', label: 'Seed 2 Loss' },
          { id: '3', state: 'neutral', shortLabel: 'D', label: 'Seed 3 Draw' },
          { id: '4', state: 'running', shortLabel: '●', label: 'Seed 4 Running' },
          { id: '5', state: 'queued', shortLabel: '○', label: 'Seed 5 Queued' },
        ],
      }),
    );

    assert.match(html, /data-mechane-outcome-strip="pips"/);
    assert.equal([...html.matchAll(/data-pip-state="/g)].length, 5);
    assert.ok(html.includes('>W</li>'));
    assert.ok(html.includes('>L</li>'));
    assert.ok(html.includes('>D</li>'));
    assert.ok(html.includes('Seed 1 Win, Seed 2 Loss, Seed 3 Draw, Seed 4 Running, Seed 5 Queued'));
  });

  await test('switches to crisp tabular W·D·L summary above 8 items or when counts are supplied', () => {
    const countsHtml = renderToStaticMarkup(
      createElement(OutcomeStripCell, {
        kind: 'categorical',
        counts: { positive: 24, neutral: 4, negative: 12, errors: 1 },
      }),
    );

    assert.match(countsHtml, /data-mechane-outcome-strip="summary"/);
    assert.ok(countsHtml.includes('24W'));
    assert.ok(countsHtml.includes('4D'));
    assert.ok(countsHtml.includes('12L'));
    assert.match(countsHtml, /data-outcome-strip-errors=""[^>]*>1×<\/span>/);

    const manyItems: readonly OutcomeStripItem[] = Array.from({ length: 10 }, (_, idx) => ({
      id: `i-${idx}`,
      state: idx < 6 ? 'positive' : idx < 9 ? 'negative' : 'failed',
    }));

    const autoSummaryHtml = renderToStaticMarkup(
      createElement(OutcomeStripCell, { kind: 'categorical', items: manyItems }),
    );

    assert.match(autoSummaryHtml, /data-mechane-outcome-strip="summary"/);
    assert.ok(autoSummaryHtml.includes('6W'));
    assert.ok(autoSummaryHtml.includes('3L'));
    assert.match(autoSummaryHtml, /data-outcome-strip-errors=""[^>]*>1×<\/span>/);

    // Queued-only and canceled counts render N○ / N— without misleading 0W · 0L
    const queuedOnlyHtml = renderToStaticMarkup(
      createElement(OutcomeStripCell, {
        kind: 'categorical',
        items: Array.from({ length: 9 }, (_, idx) => ({ id: `q-${idx}`, state: 'queued' as const })),
      }),
    );

    assert.match(queuedOnlyHtml, /data-mechane-outcome-strip="summary"/);
    assert.ok(queuedOnlyHtml.includes('9○'));
    assert.ok(queuedOnlyHtml.includes('9 queued'));
    assert.ok(!queuedOnlyHtml.includes('0W'));
    assert.ok(!queuedOnlyHtml.includes('0L'));

    const canceledHtml = renderToStaticMarkup(
      createElement(OutcomeStripCell, {
        kind: 'categorical',
        counts: { positive: 2, negative: 1, queued: 3, canceled: 4 },
      }),
    );

    assert.ok(canceledHtml.includes('3○'));
    assert.ok(canceledHtml.includes('4—'));
    assert.ok(canceledHtml.includes('3 queued, 4 canceled'));

    // Retrying pip uses distinct ↻ glyph; nonfinite / negative counts show Invalid value
    const retryingPipHtml = renderToStaticMarkup(
      createElement(OutcomeStripCell, {
        kind: 'categorical',
        items: [
          { id: 'r1', state: 'running' },
          { id: 'r2', state: 'retrying' },
        ],
      }),
    );

    assert.ok(retryingPipHtml.includes('>●</li>'));
    assert.ok(retryingPipHtml.includes('>↻</li>'));

    const nonfiniteCountsHtml = renderToStaticMarkup(
      createElement(OutcomeStripCell, {
        kind: 'categorical',
        counts: { positive: Number.NaN, negative: Number.POSITIVE_INFINITY },
      }),
    );

    assert.match(nonfiniteCountsHtml, /data-mechane-outcome-strip="invalid"/);
    assert.ok(nonfiniteCountsHtml.includes('Invalid value'));
    assert.doesNotMatch(nonfiniteCountsHtml, /NaN|∞/);

    const negativeDistributionHtml = renderToStaticMarkup(
      createElement(OutcomeStripCell, {
        kind: 'distribution',
        min: 0.9,
        median: 0.5,
        max: 0.2,
        count: 3,
        locale: 'en-US',
      }),
    );

    assert.match(negativeDistributionHtml, /data-mechane-outcome-strip="invalid"/);
    assert.ok(negativeDistributionHtml.includes('Invalid value'));
  });

  await test('renders distribution min/median/max horizontal range bar on fixed domain and Unavailable when missing', () => {
    const html = renderToStaticMarkup(
      createElement(OutcomeStripCell, {
        kind: 'distribution',
        min: 0.42,
        median: 0.71,
        max: 0.88,
        count: 6,
        domain: [0, 1],
        locale: 'en-US',
        format: { style: 'percent', maximumFractionDigits: 1 },
      }),
    );

    assert.match(html, /data-mechane-outcome-strip="distribution"/);
    assert.match(html, /data-distribution-track=""/);
    assert.match(html, /data-distribution-span=""/);
    assert.match(html, /data-distribution-median=""/);
    assert.ok(html.includes('42%'));
    assert.ok(html.includes('88%'));
    assert.ok(html.includes('Median 71%'));

    const missingHtml = renderToStaticMarkup(
      createElement(OutcomeStripCell, {
        kind: 'distribution',
        min: null,
        median: null,
        max: null,
        count: 0,
        locale: 'en-US',
      }),
    );

    assert.match(missingHtml, /data-mechane-outcome-strip="missing"/);
    assert.ok(missingHtml.includes('Unavailable'));
  });

  await test('allows rendering tableColumns.bar and OutcomeStripCell inside audited tableColumns.unsafeCell in mechane-elements-check', () => {
    const dir = mkdtempSync(join(tmpdir(), 'outcome-strip-check-'));
    try {
      const samplePath = join(dir, 'SampleTable.tsx');
      writeFileSync(
        samplePath,
        [
          "import { OutcomeStripCell } from '@mechane-ai/elements/charts/cells';",
          "import { DataTable, tableColumns } from '@mechane-ai/elements/collections';",
          "import type { DataTableColumn } from '@mechane-ai/elements/collections';",
          '',
          'type Row = { readonly id: string; readonly name: string; readonly score: number; readonly wins: number; readonly losses: number };',
          '',
          'const columns: readonly DataTableColumn<Row>[] = [',
          "  tableColumns.primary<Row>({ id: 'name', label: 'Opponent', value: (row) => row.name }),",
          '  tableColumns.bar<Row>({',
          "    id: 'score',",
          "    label: 'Score',",
          '    value: (row) => row.score,',
          '    domain: [0, 1],',
          '  }),',
          '  tableColumns.unsafeCell<Row>({',
          "    id: 'outcomes',",
          "    label: 'Outcomes',",
          "    role: 'text',",
          "    reason: 'OutcomeStripCell renders compact multi-seed categorical pip summaries.',",
          '    cell: (row) => <OutcomeStripCell kind="categorical" counts={{ positive: row.wins, negative: row.losses }} />,',
          '  }),',
          '];',
          '',
          'export function SampleTable({ rows }: { readonly rows: readonly Row[] }) {',
          '  return (',
          '    <DataTable',
          "      query={{ mode: 'static', reason: 'Fixed evaluation breakdown.' }}",
          '      rowAction={{ href: (row) => `/opponents/${row.id}` }}',
          '      rows={rows}',
          '      columns={columns}',
          '      getRowId={(row) => row.id}',
          '      caption="Opponent outcomes"',
          '      empty="No opponents."',
          '    />',
          '  );',
          '}',
          '',
        ].join('\n'),
      );

      const report = checkElementsPaths([samplePath], { maxUnsafe: 1 });
      assert.deepEqual(report.errors, []);
      assert.equal(report.unsafeRefs.length, 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }

    const source = readFileSync(resolve(REPO_ROOT, 'packages/charts/src/cells/outcome-strip-cell.tsx'), 'utf8');
    assert.match(source, /fontVariantNumeric: 'tabular-nums'/);
    assert.doesNotMatch(source, /#[0-9a-f]{3,8}/i);
    assert.doesNotMatch(source, /\/unsafe/);
  });
});

loaderHook.deregister();
