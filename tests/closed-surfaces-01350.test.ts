import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { checkElementsPaths } from '../bin/mechane-elements-check.mjs';
import { chartSurface, statusMatrixSurface as chartsStatusMatrixSurface } from '../packages/charts/src/index.ts';
import type { StatusMatrixSurfaceSpec } from '../packages/charts/src/matrix/index.ts';
import { statusMatrixSurface } from '../packages/charts/src/matrix/index.ts';
import { isInternalTableColumn, resolveTableColumn } from '../packages/collections/src/data-table-layout.tsx';
import {
  collectionSurface,
  detailsSurface,
  detailItems,
  metricsSurface,
  tableColumns,
} from '../packages/collections/src/index.ts';
import type {
  BenchmarkColumnSpec,
  DataTableColumn,
  OutcomeStripColumnSpec,
} from '../packages/collections/src/index.ts';
import { runProgressSurface } from '../packages/feedback/src/index.ts';
import type { RunProgressSurfaceSpec } from '../packages/feedback/src/index.ts';
import { isSurface, resolveSurfaceRecord } from '../packages/foundations/src/surface-descriptor.ts';
import { FocusPage, RecordPage } from '../packages/layout/src/index.ts';
import type { FocusPageProps } from '../packages/layout/src/index.ts';

type EvalRow = {
  readonly id: string;
  readonly model: string;
  readonly score: number | null;
  readonly min: number;
  readonly max: number;
  readonly baseline: number;
  readonly poolSize: number;
  readonly deltaLabel: string;
  readonly rankLabel: string;
  readonly wins: number;
  readonly draws: number;
  readonly losses: number;
  readonly errors: number;
};

type RunBundle = {
  readonly id: string;
  readonly name: string;
  readonly completed: number;
  readonly total: number;
  readonly activeJobs: number;
  readonly errorCount: number;
  readonly rows: readonly EvalRow[];
};

const sampleRows: readonly EvalRow[] = [
  {
    id: 'm1',
    model: 'alpha-v2',
    score: 0.784,
    min: 0.52,
    max: 0.86,
    baseline: 0.758,
    poolSize: 7,
    deltaLabel: '+2.6 pp',
    rankLabel: '#2/7',
    wins: 6,
    draws: 1,
    losses: 1,
    errors: 0,
  },
  {
    id: 'm2',
    model: 'beta-v1',
    score: 0.612,
    min: 0.52,
    max: 0.86,
    baseline: 0.758,
    poolSize: 7,
    deltaLabel: '-14.6 pp',
    rankLabel: '#6/7',
    wins: 2,
    draws: 0,
    losses: 5,
    errors: 1,
  },
];

const sampleRun: RunBundle = {
  id: 'run-135',
  name: 'Multi-scale evaluation #135',
  completed: 14,
  total: 16,
  activeJobs: 2,
  errorCount: 1,
  rows: sampleRows,
};

export type ClosedSurfaces01350TypeContracts = readonly [
  StatusMatrixSurfaceSpec<RunBundle>,
  RunProgressSurfaceSpec<RunBundle>,
  BenchmarkColumnSpec<EvalRow, true>,
  OutcomeStripColumnSpec<EvalRow, false>,
];

await describe('0.135.0 closed surfaces, branded columns, and collectionSurface actions', async () => {
  await test('statusMatrixSurface creates a WeakMap-registered inset chart Surface and renders inside RecordPage tabs', () => {
    assert.equal(statusMatrixSurface, chartsStatusMatrixSurface);

    const spec: StatusMatrixSurfaceSpec<RunBundle> = {
      title: 'Evaluation matrix',
      density: 'compact',
      report: { meta: '2 sections' },
      headerStatus: '14 / 16 complete',
      outcomes: {
        win: { label: 'Win', shortLabel: 'W', tone: 'positive' },
        loss: { label: 'Loss', shortLabel: 'L', tone: 'negative' },
      },
      sections: [
        {
          id: 'main',
          label: 'Matches',
          columns: [{ id: 'opp-a', label: 'Opponent A', shortLabel: 'Opp A' }],
          rows: [{ id: 'alpha', label: 'alpha-v2', summary: '78.4%' }],
        },
      ],
      cells: [
        {
          id: 'alpha:opp-a',
          sectionId: 'main',
          rowId: 'alpha',
          columnId: 'opp-a',
          lifecycle: 'complete',
          result: { kind: 'outcome', outcomeId: 'win' },
        },
      ],
      selected: 'alpha:opp-a',
      onSelectedChange: () => {},
    };

    const directSurface = statusMatrixSurface(spec);
    const viaChartSurface = chartSurface<RunBundle>({ chart: 'status-matrix', spec });

    for (const surface of [directSurface, viaChartSurface]) {
      assert.equal(isSurface(surface), true);
      assert.equal(isSurface({ ...surface }), false);

      const record = resolveSurfaceRecord(surface);

      assert.equal(record.kind, 'chart');
      assert.equal(record.bleed, 'inset');
      assert.equal(record.title, 'Evaluation matrix');

      const placeholderHtml = renderToStaticMarkup(
        record.renderPlaceholder({ surfaceId: 'matrix-tab', owner: 'tab', isTabSoleSurface: true }),
      );

      assert.ok(placeholderHtml.includes('Evaluation matrix'));
    }

    const html = renderToStaticMarkup(
      createElement(RecordPage<RunBundle, 'matrix' | 'details'>, {
        title: (run) => run.name,
        back: { label: 'Runs', href: '/runs' },
        read: { status: 'ready', data: sampleRun, resourceKey: sampleRun.id },
        body: {
          kind: 'tabs',
          label: 'Run views',
          defaultSelectedId: 'matrix',
          tabs: [
            { id: 'matrix', label: 'Matrix', body: { kind: 'single', surface: directSurface } },
            {
              id: 'details',
              label: 'Details',
              body: {
                kind: 'single',
                surface: detailsSurface<RunBundle>({ fields: (run) => [detailItems.copyId('Run ID', run.id)] }),
              },
            },
          ],
        },
      }),
    );

    assert.match(html, /data-mechane-surface-kind="chart"/);
    assert.match(html, /data-mechane-bleed="inset"/);
    assert.match(html, /data-mechane-chart-header-owner="host"/);
    assert.ok(html.includes('alpha-v2'));
    assert.ok(html.includes('14 / 16 complete'));
  });

  await test('runProgressSurface creates an inset progress Surface and composes cleanly with metricsSurface summary in RecordPage Overview', () => {
    const surface = runProgressSurface<RunBundle>({
      title: 'Run progress',
      plannedTotal: (run) => run.total,
      lanes: (run) => [
        {
          id: 'arena',
          title: 'Arena matches',
          summary: `${run.completed} / ${run.total}`,
          plannedTotal: run.total,
          items: [
            { id: 'j1', label: 'alpha vs gamma', state: 'positive', shortLabel: 'W' },
            { id: 'j2', label: 'beta vs gamma', state: 'running' },
          ],
        },
      ],
    });

    assert.equal(isSurface(surface), true);
    assert.equal(isSurface({ ...surface }), false);

    const record = resolveSurfaceRecord(surface);

    assert.equal(record.kind, 'progress');
    assert.equal(record.bleed, 'inset');
    assert.equal(record.title, 'Run progress');

    const placeholderHtml = renderToStaticMarkup(
      record.renderPlaceholder({ surfaceId: 'overview', owner: 'tab', isTabSoleSurface: true }),
    );

    assert.match(placeholderHtml, /data-mechane-placeholder=""/);

    // Sole-tab host automatically hides duplicate RunProgressMap title while keeping sr-only heading.
    const soleTabHtml = renderToStaticMarkup(
      record.render(sampleRun, { surfaceId: 'progress-tab', owner: 'tab', isTabSoleSurface: true }),
    );

    assert.match(soleTabHtml, /data-mechane-run-progress-map=""/);
    assert.match(soleTabHtml, /data-mechane-sr-only=""/);

    // Overview tab with metricsSurface summary + runProgressSurface renders both bands cleanly.
    const overviewHtml = renderToStaticMarkup(
      createElement(RecordPage<RunBundle, 'overview' | 'details'>, {
        title: (run) => run.name,
        back: { label: 'Runs', href: '/runs' },
        read: { status: 'ready', data: sampleRun, resourceKey: sampleRun.id },
        status: () => ({ label: 'Running', tone: 'warning' as const }),
        body: {
          kind: 'tabs',
          label: 'Run views',
          defaultSelectedId: 'overview',
          tabs: [
            {
              id: 'overview',
              label: 'Overview',
              body: {
                kind: 'single',
                summary: metricsSurface<RunBundle>({
                  items: (run) => [
                    { label: 'Completed', value: `${run.completed} / ${run.total}` },
                    { label: 'Active jobs', value: run.activeJobs },
                    { label: 'Errors', value: run.errorCount },
                  ],
                }),
                surface,
              },
            },
            {
              id: 'details',
              label: 'Details',
              body: {
                kind: 'single',
                surface: detailsSurface<RunBundle>({ fields: (run) => [detailItems.copyId('Run ID', run.id)] }),
              },
            },
          ],
        },
      }),
    );

    assert.match(overviewHtml, /data-mechane-block="summary"/);
    assert.match(overviewHtml, /data-mechane-metric=""/);
    assert.match(overviewHtml, /data-mechane-surface-kind="progress"/);
    assert.match(overviewHtml, /data-mechane-bleed="inset"/);
    assert.match(overviewHtml, /data-mechane-run-progress-map=""/);
    assert.ok(overviewHtml.includes('Arena matches'));
    assert.ok(overviewHtml.includes('Active jobs'));
  });

  await test('tableColumns.benchmark, tableColumns.outcomeStrip, and collectionSurface actions work inside closed RecordPage tabs', () => {
    const benchmarkCol = tableColumns.benchmark<EvalRow, true>({
      id: 'score',
      label: 'Score',
      canSort: true,
      value: (row) => row.score,
      min: (row) => row.min,
      max: (row) => row.max,
      baseline: (row) => row.baseline,
      poolSize: (row) => row.poolSize,
      deltaLabel: (row) => row.deltaLabel,
      rankLabel: (row) => row.rankLabel,
      format: { style: 'percent', maximumFractionDigits: 1 },
    });

    const outcomeCol = tableColumns.outcomeStrip<EvalRow, true>({
      id: 'outcomes',
      label: 'Outcomes',
      canSort: true,
      sortValue: (row) => row.wins,
      strip: (row) => ({
        kind: 'categorical',
        counts: { positive: row.wins, neutral: row.draws, negative: row.losses, errors: row.errors },
      }),
    });

    assert.equal(isInternalTableColumn(benchmarkCol), true);
    assert.equal(isInternalTableColumn(outcomeCol), true);

    const internalBenchmark = resolveTableColumn(benchmarkCol);
    const internalOutcome = resolveTableColumn(outcomeCol);

    assert.equal(internalBenchmark.role, 'number');
    assert.equal(internalBenchmark.sortValue?.(sampleRows[0]!), 0.784);
    assert.equal(internalOutcome.role, 'status');
    assert.equal(internalOutcome.sortValue?.(sampleRows[0]!), 6);

    const columns: readonly DataTableColumn<EvalRow>[] = [
      tableColumns.primary<EvalRow>({ id: 'model', label: 'Model', text: (row) => row.model }),
      benchmarkCol,
      outcomeCol,
    ];

    const tableHtml = renderToStaticMarkup(
      createElement(RecordPage<RunBundle, 'leaderboard' | 'details'>, {
        title: (run) => run.name,
        back: { label: 'Runs', href: '/runs' },
        read: { status: 'ready', data: sampleRun, resourceKey: sampleRun.id },
        body: {
          kind: 'tabs',
          label: 'Run views',
          defaultSelectedId: 'leaderboard',
          tabs: [
            {
              id: 'leaderboard',
              label: 'Leaderboard',
              body: {
                kind: 'single',
                surface: collectionSurface<EvalRow, RunBundle>({
                  caption: 'Leaderboard',
                  data: (run) => run.rows,
                  columns,
                  getRowId: (row) => row.id,
                  rowAction: { kind: 'navigation', href: (row) => `/models/${row.id}` },
                  actions: (run) =>
                    run.errorCount > 0
                      ? [{ kind: 'local', label: `Errors (${run.errorCount})`, onAction: () => {} }]
                      : [],
                }),
              },
            },
            {
              id: 'details',
              label: 'Details',
              body: {
                kind: 'single',
                surface: detailsSurface<RunBundle>({ fields: (run) => [detailItems.copyId('Run ID', run.id)] }),
              },
            },
          ],
        },
      }),
    );

    assert.match(tableHtml, /data-mechane-benchmark-cell="compared"/);
    assert.match(tableHtml, /data-mechane-outcome-strip="summary"/);
    assert.ok(tableHtml.includes('78.4%'));
    assert.ok(tableHtml.includes('+2.6 pp'));
    assert.ok(tableHtml.includes('#2/7'));
    assert.ok(tableHtml.includes('Errors (1)'));
  });

  await test('multi-scale evaluation RecordPage passes mechane-elements-check with zero errors and zero unsafe refs', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mechane-01350-check-'));

    try {
      const pagePath = join(dir, 'EvaluationRunPage.tsx');

      writeFileSync(
        pagePath,
        [
          "import { statusMatrixSurface } from '@mechane-ai/elements/charts/matrix';",
          "import { collectionSurface, metricsSurface, tableColumns } from '@mechane-ai/elements/collections';",
          "import type { DataTableColumn } from '@mechane-ai/elements/collections';",
          "import { runProgressSurface } from '@mechane-ai/elements/feedback';",
          "import type { PageRead } from '@mechane-ai/elements/feedback';",
          "import { RecordPage } from '@mechane-ai/elements/layout';",
          '',
          'type ModelRow = {',
          '  readonly id: string;',
          '  readonly name: string;',
          '  readonly score: number | null;',
          '  readonly wins: number;',
          '  readonly losses: number;',
          '};',
          '',
          'type RunData = {',
          '  readonly id: string;',
          '  readonly name: string;',
          '  readonly completed: number;',
          '  readonly total: number;',
          '  readonly errorCount: number;',
          '  readonly rows: readonly ModelRow[];',
          '};',
          '',
          'const columns: readonly DataTableColumn<ModelRow>[] = [',
          "  tableColumns.primary<ModelRow>({ id: 'name', label: 'Model', text: (row) => row.name }),",
          '  tableColumns.benchmark<ModelRow, true>({',
          "    id: 'score',",
          "    label: 'Score',",
          '    canSort: true,',
          '    value: (row) => row.score,',
          '    min: 0,',
          '    max: 1,',
          '    baseline: 0.5,',
          '    poolSize: 6,',
          '  }),',
          '  tableColumns.outcomeStrip<ModelRow>({',
          "    id: 'outcomes',",
          "    label: 'Outcomes',",
          "    strip: (row) => ({ kind: 'categorical', counts: { positive: row.wins, negative: row.losses } }),",
          '  }),',
          '];',
          '',
          'export function EvaluationRunPage({ read, onShowErrors }: { readonly read: PageRead<RunData>; readonly onShowErrors: () => void }) {',
          '  return (',
          '    <RecordPage',
          "      back={{ label: 'Runs', href: '/runs' }}",
          '      title={(run) => run.name}',
          '      read={read}',
          '      body={{',
          "        kind: 'tabs',",
          "        label: 'Run views',",
          '        tabs: [',
          '          {',
          "            id: 'overview',",
          "            label: 'Overview',",
          '            body: {',
          "              kind: 'single',",
          '              summary: metricsSurface<RunData>({',
          '                items: (run) => [',
          "                  { label: 'Completed', value: `${run.completed} / ${run.total}` },",
          "                  { label: 'Errors', value: run.errorCount },",
          '                ],',
          '              }),',
          '              surface: runProgressSurface<RunData>({',
          "                title: 'Run progress',",
          '                plannedTotal: (run) => run.total,',
          '                items: [],',
          '              }),',
          '            },',
          '          },',
          '          {',
          "            id: 'matrix',",
          "            label: 'Matrix',",
          '            body: {',
          "              kind: 'single',",
          '              surface: statusMatrixSurface<RunData>({',
          "                title: 'Evaluation matrix',",
          "                density: 'compact',",
          '                sections: [],',
          '                cells: [],',
          '              }),',
          '            },',
          '          },',
          '          {',
          "            id: 'leaderboard',",
          "            label: 'Leaderboard',",
          '            body: {',
          "              kind: 'single',",
          '              surface: collectionSurface<ModelRow, RunData>({',
          "                caption: 'Leaderboard',",
          '                data: (run) => run.rows,',
          '                columns,',
          '                getRowId: (row) => row.id,',
          "                rowAction: { kind: 'navigation', href: (row) => `/models/${row.id}` },",
          '                actions: (run) =>',
          "                  run.errorCount > 0 ? [{ kind: 'local', label: `Errors (${run.errorCount})`, onAction: onShowErrors }] : [],",
          '              }),',
          '            },',
          '          },',
          '        ],',
          '      }}',
          '    />',
          '  );',
          '}',
          '',
        ].join('\n'),
      );

      const report = checkElementsPaths([pagePath], { maxUnsafe: 0 });

      assert.deepEqual(report.errors, []);
      assert.deepEqual(report.unsafeRefs, []);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  await test('FocusPage renders legacy pre-compiled children cleanly while preserving read-state protection and strict TS types', () => {
    // @ts-expect-error FocusPage public TypeScript props still require body and reject children
    const rejectedProps: FocusPageProps = { children: 'Sign in' };
    assert.ok(rejectedProps !== undefined);

    const legacyFocusPage = FocusPage as unknown as (props: {
      readonly title?: string;
      readonly read?: unknown;
      readonly children?: unknown;
    }) => unknown;
    const secretNode = createElement('section', null, createElement('h1', null, 'Sign in to Softmax'));

    // 1. No read: renders legacy children directly without crashing or emitting a skeleton header.
    const noReadHtml = renderToStaticMarkup(createElement(legacyFocusPage as never, null, secretNode));
    assert.match(noReadHtml, /data-mechane-page="focus"/);
    assert.ok(noReadHtml.includes('Sign in to Softmax'));

    // 2. Ready read: renders legacy children inside AsyncRegion ready state.
    const readyHtml = renderToStaticMarkup(
      createElement(
        legacyFocusPage as never,
        { title: 'Sign in', read: { status: 'ready', data: { ok: true }, resourceKey: 'auth' } },
        secretNode,
      ),
    );
    assert.match(readyHtml, /data-mechane-read-state="ready"/);
    assert.ok(readyHtml.includes('Sign in to Softmax'));

    // 3. Cold pending read: withholds legacy children and renders placeholder.
    const pendingHtml = renderToStaticMarkup(
      createElement(
        legacyFocusPage as never,
        { title: 'Sign in', read: { status: 'pending', resourceKey: 'auth' } },
        secretNode,
      ),
    );
    assert.match(pendingHtml, /data-mechane-read-state="cold"/);
    assert.match(pendingHtml, /data-mechane-placeholder=""/);
    assert.equal(pendingHtml.includes('Sign in to Softmax'), false);

    // 4. Cold retryable failed read: withholds legacy children and renders error + Retry button.
    const failedHtml = renderToStaticMarkup(
      createElement(
        legacyFocusPage as never,
        {
          title: 'Sign in',
          read: { status: 'failed', message: 'Identity service unreachable.', onRetry: () => {}, resourceKey: 'auth' },
        },
        secretNode,
      ),
    );
    assert.match(failedHtml, /data-mechane-read-state="failed"/);
    assert.ok(failedHtml.includes('Could not load data'));
    assert.ok(failedHtml.includes('Identity service unreachable.'));
    assert.ok(failedHtml.includes('Retry'));
    assert.equal(failedHtml.includes('Sign in to Softmax'), false);

    // 5. Forbidden read (even with stale data): withholds legacy children and omits Retry button.
    const forbiddenHtml = renderToStaticMarkup(
      createElement(
        legacyFocusPage as never,
        {
          title: 'Sign in',
          read: {
            status: 'failed',
            kind: 'forbidden',
            message: 'Session expired.',
            data: { stale: true },
            onRetry: () => {},
            resourceKey: 'auth',
          },
        },
        secretNode,
      ),
    );
    assert.match(forbiddenHtml, /data-mechane-read-state="failed"/);
    assert.ok(forbiddenHtml.includes('Access denied'));
    assert.ok(forbiddenHtml.includes('Session expired.'));
    assert.equal(forbiddenHtml.includes('Retry'), false);
    assert.equal(forbiddenHtml.includes('Sign in to Softmax'), false);
  });
});
