import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { checkElementsPaths } from '../bin/mechane-elements-check.mjs';
import type { OutcomeStripCellProps, OutcomeStripItem } from '../packages/charts/src/cells/index.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

const { OutcomeStripCell } = await import('../packages/charts/src/cells/index.ts');

// Compile-time type contract check
const invalidItem: OutcomeStripItem = {
  id: 'bad',
  // @ts-expect-error OutcomeStripState rejects unknown states
  state: 'unknown',
};

export type OutcomeStripTypeContracts = readonly [typeof invalidItem, OutcomeStripCellProps];

await describe('OutcomeStripCell primitive', async () => {
  await test('renders continuous aligned ticks up to 24 items with floating hover card and sr-only summary', () => {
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
    assert.equal([...html.matchAll(/data-outcome-pip-visual=""/g)].length, 5);
    assert.match(html, /data-mechane-hover-card=""/);
    assert.ok(html.includes('Seed 1 Win, Seed 2 Loss, Seed 3 Draw, Seed 4 Running, Seed 5 Queued'));
  });

  await test('switches to proportional stacked outcome bar above 24 items or when counts are supplied, and supports overflow="recent"', () => {
    const countsHtml = renderToStaticMarkup(
      createElement(OutcomeStripCell, {
        kind: 'categorical',
        counts: { positive: 24, neutral: 4, negative: 12, errors: 1 },
      }),
    );

    assert.match(countsHtml, /data-mechane-outcome-strip="bar"/);
    assert.match(countsHtml, /data-outcome-strip-bar=""/);
    assert.match(countsHtml, /data-outcome-strip-error-segment=""/);
    assert.match(countsHtml, /data-mechane-hover-card=""/);
    assert.ok(countsHtml.includes('24 wins, 4 draws, 12 losses, 1 error'));

    const manyItems: readonly OutcomeStripItem[] = Array.from({ length: 30 }, (_, idx) => ({
      id: `i-${idx}`,
      state: idx < 18 ? 'positive' : idx < 29 ? 'negative' : 'failed',
    }));

    const autoBarHtml = renderToStaticMarkup(
      createElement(OutcomeStripCell, { kind: 'categorical', items: manyItems }),
    );

    assert.match(autoBarHtml, /data-mechane-outcome-strip="bar"/);
    assert.match(autoBarHtml, /data-outcome-strip-bar=""/);
    assert.match(autoBarHtml, /data-outcome-strip-error-segment=""/);
    assert.ok(autoBarHtml.includes('18 wins, 11 losses, 1 error'));

    const recentHtml = renderToStaticMarkup(
      createElement(OutcomeStripCell, { kind: 'categorical', items: manyItems, overflow: 'recent' }),
    );

    assert.match(recentHtml, /data-mechane-outcome-strip="pips"/);
    assert.equal([...recentHtml.matchAll(/data-outcome-pip-visual=""/g)].length, 24);
    assert.match(recentHtml, /data-outcome-strip-overflow-count=""[^>]*>\+6<\/span>/);

    // Queued-only and canceled counts keep accessible descriptions without misleading 0 wins / 0 losses
    const queuedOnlyHtml = renderToStaticMarkup(
      createElement(OutcomeStripCell, {
        kind: 'categorical',
        items: Array.from({ length: 26 }, (_, idx) => ({ id: `q-${idx}`, state: 'queued' as const })),
      }),
    );

    assert.match(queuedOnlyHtml, /data-mechane-outcome-strip="bar"/);
    assert.ok(queuedOnlyHtml.includes('26 queued'));
    assert.ok(!queuedOnlyHtml.includes('0 wins'));
    assert.ok(!queuedOnlyHtml.includes('0 losses'));

    const canceledHtml = renderToStaticMarkup(
      createElement(OutcomeStripCell, {
        kind: 'categorical',
        counts: { positive: 2, negative: 1, queued: 3, canceled: 4 },
      }),
    );

    assert.match(canceledHtml, /data-mechane-outcome-strip="bar"/);
    assert.ok(canceledHtml.includes('3 queued, 4 canceled'));

    // Running and retrying ticks preserve explicit state attributes; nonfinite / negative counts show Invalid value
    const retryingPipHtml = renderToStaticMarkup(
      createElement(OutcomeStripCell, {
        kind: 'categorical',
        items: [
          { id: 'r1', state: 'running' },
          { id: 'r2', state: 'retrying' },
        ],
      }),
    );

    assert.match(retryingPipHtml, /data-pip-state="running"/);
    assert.match(retryingPipHtml, /data-pip-state="retrying"/);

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

    const source = readFileSync(resolve(REPO_ROOT, 'packages/core/src/outcome-strip-cell.tsx'), 'utf8');
    assert.match(source, /fontVariantNumeric: 'tabular-nums'/);
    assert.doesNotMatch(source, /#[0-9a-f]{3,8}/i);
    assert.doesNotMatch(source, /\/unsafe/);
  });
});
