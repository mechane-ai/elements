import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { checkElementsPaths } from '../bin/mechane-elements-check.mjs';
import { OutcomeStripCell, outcomeStripLimits } from '../packages/charts/src/cells/index.ts';
import type {
  OutcomeStripItem,
  OutcomeStripNumericTone,
  OutcomeStripOverflow,
} from '../packages/charts/src/cells/index.ts';
import {
  DataTable,
  defineTableSection,
  tableColumns,
  tableSectionsSurface,
} from '../packages/collections/src/index.ts';
import type {
  DataTableColumn,
  DataTableDensity,
  TableSectionAction,
  TableSectionSpec,
  TableSectionsSurfaceSpec,
} from '../packages/collections/src/index.ts';
import { isSurface, resolveSurfaceRecord } from '../packages/foundations/src/surface-descriptor.ts';
import { RecordPage } from '../packages/layout/src/index.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

interface OpponentRow {
  readonly id: string;
  readonly name: string;
  readonly elo: string;
  readonly record: string;
  readonly items: readonly OutcomeStripItem[];
}

interface TrialRow {
  readonly id: string;
  readonly task: string;
  readonly score: number;
  readonly min: number;
  readonly max: number;
  readonly baseline: number;
  readonly deltaLabel: string;
  readonly rankLabel: string;
  readonly items: readonly OutcomeStripItem[];
}

interface EvalRunData {
  readonly id: string;
  readonly name: string;
  readonly opponents: readonly OpponentRow[];
  readonly trials: readonly TrialRow[];
}

export type TableSectionsOutcomeStrip01380TypeContracts = readonly [
  OutcomeStripNumericTone,
  OutcomeStripOverflow,
  DataTableDensity,
  TableSectionAction,
  TableSectionSpec<OpponentRow>,
  TableSectionsSurfaceSpec<EvalRunData>,
];

function makeSeedItems(count: number, includeError = false): readonly OutcomeStripItem[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `seed-${idx + 1}`,
    label: `Seed ${idx + 1}`,
    state:
      includeError && idx === count - 1
        ? 'failed'
        : idx % 3 === 0
          ? 'positive'
          : idx % 3 === 1
            ? 'negative'
            : 'neutral',
    href: idx < count - 2 ? `/replays/seed-${idx + 1}` : undefined,
    tooltipTitle: `Opponent · Seed ${idx + 1}`,
    tooltipDetail: idx % 3 === 0 ? 'Win · 14,200 ticks' : 'Loss · 11,400 ticks',
  }));
}

await describe('0.138.0 canonical OutcomeStripCell, compact DataTable, and tableSectionsSurface', async () => {
  await test('OutcomeStripCell renders up to 24 continuous ticks with diverging numericTone, link/non-link pips, and floating hover card', () => {
    assert.equal(outcomeStripLimits.maxInlinePips, 24);

    const twentyMixed: readonly OutcomeStripItem[] = [
      ...Array.from({ length: 16 }, (_, idx) => ({
        id: `m-${idx + 1}`,
        label: `Match ${idx + 1}`,
        state: (idx % 2 === 0 ? 'positive' : 'negative') as OutcomeStripItem['state'],
        href: `/replays/m-${idx + 1}`,
        tooltipTitle: `Alpha · Match ${idx + 1}`,
        tooltipDetail: idx % 2 === 0 ? 'Win · 12,100 ticks' : 'Loss · 9,800 ticks',
      })),
      {
        id: 'n-1',
        label: 'Trial 1',
        state: 'complete',
        numericTone: 'above',
        tooltipTitle: 'Trial 1',
        tooltipDetail: '82%',
      },
      {
        id: 'n-2',
        label: 'Trial 2',
        state: 'complete',
        numericTone: 'average',
        tooltipTitle: 'Trial 2',
        tooltipDetail: '68%',
      },
      {
        id: 'n-3',
        label: 'Trial 3',
        state: 'neutral',
        numericTone: 'below',
        tooltipTitle: 'Trial 3',
        tooltipDetail: '51%',
      },
      { id: 'q-1', label: 'Trial 4', state: 'queued', tooltipTitle: 'Trial 4', tooltipDetail: 'Queued' },
    ];

    const html = renderToStaticMarkup(createElement(OutcomeStripCell, { kind: 'categorical', items: twentyMixed }));

    assert.match(html, /data-mechane-outcome-strip="pips"/);
    assert.equal([...html.matchAll(/data-outcome-pip-visual=""/g)].length, 20);
    assert.match(html, /data-item-id="n-1"[^>]*data-numeric-tone="above"/);
    assert.match(html, /data-item-id="n-2"[^>]*data-numeric-tone="average"/);
    assert.match(html, /data-item-id="n-3"[^>]*data-numeric-tone="below"/);
    assert.match(html, /<a[^>]*href="\/replays\/m-1"/);
    assert.match(html, /role="img"[^>]*tabindex="0"/);
    assert.match(html, /data-mechane-hover-card=""/);
    // Zero Light/Dark gap attributes
    assert.doesNotMatch(html, /data-group-gap/);
  });

  await test('OutcomeStripCell switches > 24 items to proportional bar (default) or recent 24 + +K badge', () => {
    const thirtyItems = makeSeedItems(30, true);

    const barHtml = renderToStaticMarkup(createElement(OutcomeStripCell, { kind: 'categorical', items: thirtyItems }));

    assert.match(barHtml, /data-mechane-outcome-strip="bar"/);
    assert.match(barHtml, /data-outcome-strip-bar=""/);
    assert.match(barHtml, /data-outcome-strip-error-segment=""/);
    assert.match(barHtml, /data-mechane-hover-card=""/);

    const recentHtml = renderToStaticMarkup(
      createElement(OutcomeStripCell, { kind: 'categorical', items: thirtyItems, overflow: 'recent' }),
    );

    assert.match(recentHtml, /data-mechane-outcome-strip="pips"/);
    assert.equal([...recentHtml.matchAll(/data-outcome-pip-visual=""/g)].length, 24);
    assert.match(recentHtml, /data-item-id="seed-7"/);
    assert.match(recentHtml, /data-item-id="seed-30"/);
    assert.doesNotMatch(recentHtml, /data-item-id="seed-1"/);
    assert.match(recentHtml, /data-outcome-strip-overflow-count=""[^>]*>\+6<\/span>/);
  });

  await test('DataTable supports compact (38px) and regular (48px) density cleanly', () => {
    const rows: readonly OpponentRow[] = [
      { id: 'alpha', name: 'Alpha', elo: '1640 Elo', record: '18–2', items: makeSeedItems(8) },
    ];
    const columns: readonly DataTableColumn<OpponentRow>[] = [
      tableColumns.primary<OpponentRow>({ id: 'name', label: 'Opponent', text: (r) => r.name }),
      tableColumns.metric<OpponentRow>({ id: 'record', label: 'Record', value: (r) => r.record }),
    ];

    const regularHtml = renderToStaticMarkup(
      createElement(DataTable<OpponentRow>, {
        caption: 'Opponents',
        rows,
        columns,
        getRowId: (r) => r.id,
        rowAction: { kind: 'navigation', href: (r) => `/opponents/${r.id}` },
        query: { mode: 'static', reason: 'Unit test static table.' },
        empty: 'No opponents.',
      }),
    );

    const compactHtml = renderToStaticMarkup(
      createElement(DataTable<OpponentRow>, {
        caption: 'Opponents',
        rows,
        columns,
        getRowId: (r) => r.id,
        rowAction: { kind: 'navigation', href: (r) => `/opponents/${r.id}` },
        query: { mode: 'static', reason: 'Unit test static table.' },
        empty: 'No opponents.',
        density: 'compact',
      }),
    );

    assert.match(regularHtml, /data-density="regular"/);
    assert.match(compactHtml, /data-density="compact"/);
  });

  await test('tableSectionsSurface composes heterogeneous Head-to-Head and Trials sections inside RecordPage', () => {
    const sampleData: EvalRunData = {
      id: 'run-138',
      name: 'Policy v14 evaluation',
      opponents: [
        { id: 'opp-alpha', name: 'Alpha', elo: '1640 Elo', record: '20–0', items: makeSeedItems(20) },
        { id: 'opp-beta', name: 'Beta', elo: '1580 Elo', record: '14–6', items: makeSeedItems(20) },
      ],
      trials: [
        {
          id: 'trial-maze',
          task: 'Maze navigation',
          score: 0.737,
          min: 0.52,
          max: 0.78,
          baseline: 0.696,
          deltaLabel: '+4.1 pp',
          rankLabel: '#1/7',
          items: [
            { id: 't1', state: 'complete', numericTone: 'above', href: '/replays/t1' },
            { id: 't2', state: 'complete', numericTone: 'average' },
            { id: 't3', state: 'complete', numericTone: 'below' },
          ],
        },
      ],
    };

    const h2hColumns: readonly DataTableColumn<OpponentRow>[] = [
      tableColumns.primary<OpponentRow>({
        id: 'opponent',
        label: 'Opponent',
        text: (r) => r.name,
        secondary: (r) => r.elo,
      }),
      tableColumns.outcomeStrip<OpponentRow>({
        id: 'matches',
        label: 'Matches',
        strip: (r) => ({ kind: 'categorical', items: r.items }),
      }),
      tableColumns.metric<OpponentRow>({ id: 'record', label: 'Record', value: (r) => r.record, width: 84 }),
    ];

    const trialColumns: readonly DataTableColumn<TrialRow>[] = [
      tableColumns.primary<TrialRow>({ id: 'task', label: 'Task', text: (r) => r.task }),
      tableColumns.outcomeStrip<TrialRow>({
        id: 'seeds',
        label: 'Seeds',
        strip: (r) => ({ kind: 'categorical', items: r.items }),
      }),
      tableColumns.benchmark<TrialRow>({
        id: 'score',
        label: 'Score',
        value: (r) => r.score,
        min: (r) => r.min,
        max: (r) => r.max,
        baseline: (r) => r.baseline,
        deltaLabel: (r) => r.deltaLabel,
        rankLabel: (r) => r.rankLabel,
        format: { style: 'percent', maximumFractionDigits: 1 },
      }),
    ];

    const surface = tableSectionsSurface<EvalRunData>({
      title: 'Run breakdown',
      sections: (run) => [
        defineTableSection<OpponentRow>({
          id: 'h2h',
          title: 'Head-to-Head',
          meta: `${run.opponents.length} opponents`,
          action: { label: 'Open matrix →', href: `/runs/${run.id}/matrix` },
          data: run.opponents,
          columns: h2hColumns,
          getRowId: (r) => r.id,
          rowAction: { kind: 'navigation', href: (r) => `/runs/${run.id}/opponents/${r.id}` },
        }),
        defineTableSection<TrialRow>({
          id: 'trials',
          title: 'Trials',
          meta: `${run.trials.length} task`,
          data: run.trials,
          columns: trialColumns,
          getRowId: (r) => r.id,
          rowAction: { kind: 'navigation', href: (r) => `/runs/${run.id}/trials/${r.id}` },
        }),
      ],
    });

    assert.equal(isSurface(surface), true);
    assert.equal(isSurface({ ...surface }), false);

    const record = resolveSurfaceRecord(surface);

    assert.equal(record.kind, 'collection');
    assert.equal(record.bleed, 'full');

    const placeholderHtml = renderToStaticMarkup(
      record.renderPlaceholder({ surfaceId: 'overview', owner: 'page', isTabSoleSurface: false }),
    );

    assert.match(placeholderHtml, /data-mechane-table=""/);
    assert.match(placeholderHtml, /data-density="compact"/);

    const pageHtml = renderToStaticMarkup(
      createElement(RecordPage<EvalRunData>, {
        title: (run) => run.name,
        back: { label: 'Runs', href: '/runs' },
        read: { status: 'ready', data: sampleData, resourceKey: sampleData.id },
        body: { kind: 'single', surface },
      }),
    );

    assert.match(pageHtml, /data-mechane-surface-kind="collection"/);
    assert.match(pageHtml, /data-mechane-bleed="full"/);
    assert.match(pageHtml, /data-mechane-surface="table-sections"/);
    assert.match(pageHtml, /data-mechane-table-section="h2h"/);
    assert.match(pageHtml, /data-mechane-table-section="trials"/);
    // Outer <section> must not duplicate DataTable's region aria-label (landmark-unique)
    assert.doesNotMatch(pageHtml, /<section[^>]*aria-label="Head-to-Head"[^>]*data-mechane-table-section="h2h"/);
    assert.doesNotMatch(pageHtml, /<section[^>]*data-mechane-table-section="h2h"[^>]*aria-label="Head-to-Head"/);
    assert.match(pageHtml, /<a href="\/runs\/run-138\/matrix" data-table-section-action="">Open matrix →<\/a>/);
    assert.match(pageHtml, /data-density="compact"/);
    // Whole-row actions present alongside replay links inside OutcomeStripCell
    assert.match(pageHtml, /<a href="\/runs\/run-138\/opponents\/opp-alpha" data-row-action="true"/);
    assert.match(pageHtml, /<a href="\/runs\/run-138\/trials\/trial-maze" data-row-action="true"/);
    assert.match(pageHtml, /href="\/replays\/seed-1"/);
    assert.match(pageHtml, /href="\/replays\/t1"/);
    // Right-aligned benchmark track + record
    assert.match(pageHtml, /data-benchmark-cell-align="end"/);
    assert.match(pageHtml, /data-mechane-benchmark-cell="compared"/);
    assert.ok(pageHtml.includes('73.7%'));
    assert.ok(pageHtml.includes('+4.1 pp'));
    assert.ok(pageHtml.includes('#1/7'));
    assert.ok(pageHtml.includes('20–0'));
  });

  await test('passes mechane-elements-check --max-unsafe=0 and verifies clean source invariants', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mechane-01380-check-'));

    try {
      const pagePath = join(dir, 'RunOverviewPage.tsx');

      writeFileSync(
        pagePath,
        [
          "import { defineTableSection, tableColumns, tableSectionsSurface } from '@mechane-ai/elements/collections';",
          "import type { DataTableColumn } from '@mechane-ai/elements/collections';",
          "import type { PageRead } from '@mechane-ai/elements/feedback';",
          "import { RecordPage } from '@mechane-ai/elements/layout';",
          '',
          'type OpponentRow = { readonly id: string; readonly name: string; readonly record: string };',
          'type RunData = { readonly id: string; readonly name: string; readonly opponents: readonly OpponentRow[] };',
          '',
          'const columns: readonly DataTableColumn<OpponentRow>[] = [',
          "  tableColumns.primary<OpponentRow>({ id: 'name', label: 'Opponent', text: (r) => r.name }),",
          '  tableColumns.outcomeStrip<OpponentRow>({',
          "    id: 'strip',",
          "    label: 'Games',",
          '    strip: (r) => ({',
          "      kind: 'categorical',",
          "      items: [{ id: r.id + '-1', state: 'positive', href: '/replays/' + r.id }],",
          '    }),',
          '  }),',
          "  tableColumns.metric<OpponentRow>({ id: 'record', label: 'Record', value: (r) => r.record }),",
          '];',
          '',
          'export function RunOverviewPage({ read }: { readonly read: PageRead<RunData> }) {',
          '  return (',
          '    <RecordPage',
          '      title={(run) => run.name}',
          "      back={{ label: 'Runs', href: '/runs' }}",
          '      read={read}',
          '      body={{',
          "        kind: 'single',",
          '        surface: tableSectionsSurface<RunData>({',
          "          title: 'Evaluation breakdown',",
          '          sections: (run) => [',
          '            defineTableSection<OpponentRow>({',
          "              id: 'h2h',",
          "              title: 'Head-to-Head',",
          '              meta: `${run.opponents.length} opponents`,',
          "              action: { label: 'Open matrix →', href: `/runs/${run.id}/matrix` },",
          '              data: run.opponents,',
          '              columns,',
          '              getRowId: (r) => r.id,',
          "              rowAction: { kind: 'navigation', href: (r) => `/opponents/${r.id}` },",
          '            }),',
          '          ],',
          '        }),',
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

    const outcomeSource = readFileSync(resolve(REPO_ROOT, 'packages/core/src/outcome-strip-cell.tsx'), 'utf8');
    assert.match(outcomeSource, /zIndex: 1/);
    assert.match(outcomeSource, /event\.stopPropagation\(\)/);
    assert.match(outcomeSource, /closest\('tr'\)\?\.querySelector<HTMLElement>\('\[data-row-action\]'\)/);
    assert.match(outcomeSource, /useFloatingHoverCard/);
    assert.match(outcomeSource, /FloatingHoverCard/);
    assert.doesNotMatch(outcomeSource, /#[0-9a-f]{3,8}/i);

    const tableStylesSource = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/data-table-styles.ts'), 'utf8');
    assert.match(tableStylesSource, /COMPACT_ROW_HEIGHT = 38/);

    const columnsSource = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/columns.tsx'), 'utf8');
    assert.match(columnsSource, /justifyContent: 'flex-end'/);

    const progressSource = readFileSync(resolve(REPO_ROOT, 'packages/feedback/src/run-progress-map.tsx'), 'utf8');
    assert.doesNotMatch(progressSource, /SubjectBenchmarkTrack/);
    assert.doesNotMatch(progressSource, /RunProgressLane/);
    assert.doesNotMatch(progressSource, /RunProgressSubjectRow/);
    assert.doesNotMatch(progressSource, /groupGapBefore/);
  });
});
