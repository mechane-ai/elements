import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StatusMatrix } from '../packages/charts/src/matrix/index.ts';
import { RunProgressMap, runProgressRegimeThresholds } from '../packages/feedback/src/index.ts';
import type {
  RunProgressItem,
  RunProgressLane,
  RunProgressNumericTone,
  RunProgressSubjectOverflow,
  RunProgressSubjectRow,
} from '../packages/feedback/src/index.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

export type DenseProgressTooltips01370TypeContracts = readonly [
  RunProgressNumericTone,
  RunProgressSubjectOverflow,
  RunProgressItem,
  RunProgressSubjectRow,
];

function makeItems(count: number, includeError = false): readonly RunProgressItem[] {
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
    detail: `Tick ${1000 + idx * 100}`,
  }));
}

await describe('0.137.0 dense RunProgressMap subjects, smart overflow, and continuous floating hover cards', async () => {
  await test('renders dense 1-row subject tracks with gap-bridging micro-pips, groupGapBefore, numericTone, and suppressed lane wrapper header', () => {
    assert.equal(runProgressRegimeThresholds.maxVisiblePips, 24);

    const lanes: readonly RunProgressLane[] = [
      {
        id: 'h2h',
        title: 'Head-to-head',
        summary: '4–2 overall',
        plannedTotal: 6,
        subjects: [
          {
            id: 'alpha',
            label: 'Alpha',
            secondary: '1640 Elo',
            summary: '4–2',
            items: [
              {
                id: 'l1',
                label: 'Light 1',
                state: 'positive',
                href: '/matches/l1',
                tooltipTitle: 'Alpha · Light 1',
                tooltipDetail: 'Win · 14,200 ticks',
              },
              { id: 'l2', label: 'Light 2', state: 'negative' },
              { id: 'd1', label: 'Dark 1', state: 'positive', groupGapBefore: true },
              { id: 'n1', label: 'Score 1', state: 'complete', numericTone: 'above' },
              { id: 'n2', label: 'Score 2', state: 'complete', numericTone: 'average' },
              { id: 'n3', label: 'Score 3', state: 'neutral', numericTone: 'below' },
            ],
          },
        ],
      },
    ];

    const html = renderToStaticMarkup(
      createElement(RunProgressMap, {
        title: 'Run progress',
        plannedTotal: 6,
        lanes,
        completeSummary: 'Should not render on lanes',
      }),
    );

    // Wrapper header and top-right mono summary are suppressed when lanes are used, while sr-only title stays for aria-labelledby.
    assert.doesNotMatch(html, /data-run-progress-header=""/);
    assert.doesNotMatch(html, /data-run-progress-summary=""/);
    assert.doesNotMatch(html, /Should not render on lanes/);
    assert.match(html, /data-mechane-sr-only=""[^>]*>Run progress<\/p>/);

    // Dense subject row, gap-bridging micro-pip visuals, groupGapBefore, and numericTone markers render cleanly.
    assert.match(html, /data-subject-row=""/);
    assert.equal([...html.matchAll(/data-micro-pip-visual=""/g)].length, 6);
    assert.match(html, /data-item-id="d1"[^>]*data-group-gap=""/);
    assert.match(html, /data-item-id="n1"[^>]*data-numeric-tone="above"/);
    assert.match(html, /data-item-id="n2"[^>]*data-numeric-tone="average"/);
    assert.match(html, /data-item-id="n3"[^>]*data-numeric-tone="below"/);

    // Continuous floating hover card is wired in and bottom readout stays sr-only.
    assert.match(html, /data-mechane-hover-card=""/);
    assert.match(html, /data-lane-readout=""/);
  });

  await test('switches > 24 subject items to proportional overflow bar (default) or recent 24 + +K count badge', () => {
    const lanes: readonly RunProgressLane[] = [
      {
        id: 'sweep',
        title: 'Multi-seed sweep',
        summary: '60 jobs',
        plannedTotal: 60,
        subjects: [
          { id: 'bar-subject', label: 'Unordered sweep', summary: '19–10–1', items: makeItems(30, true) },
          {
            id: 'recent-subject',
            label: 'Chronological series',
            summary: '30 runs',
            overflow: 'recent',
            items: makeItems(30, false),
          },
        ],
      },
    ];

    const html = renderToStaticMarkup(
      createElement(RunProgressMap, { title: 'Sweep overview', plannedTotal: 60, lanes }),
    );

    // Default overflow ('bar') renders proportional bar with guaranteed error segment instead of 30 pips.
    assert.match(html, /data-subject-id="bar-subject"[\s\S]*data-subject-overflow-bar=""/);
    assert.match(html, /data-subject-overflow-error-segment=""/);

    // Explicit overflow: 'recent' renders the last 24 discrete micro-pips plus a quiet +6 badge.
    const recentStart = html.indexOf('data-subject-id="recent-subject"');
    assert.ok(recentStart >= 0);
    const recentSegment = html.slice(recentStart);

    assert.equal([...recentSegment.matchAll(/data-micro-pip-visual=""/g)].length, 24);
    assert.match(recentSegment, /data-item-id="seed-7"/);
    assert.match(recentSegment, /data-item-id="seed-30"/);
    assert.doesNotMatch(recentSegment, /data-item-id="seed-1"/);
    assert.match(recentSegment, /data-subject-overflow-count=""[^>]*>\+6<\/span>/);
  });

  await test('StatusMatrix replaces visible bottom readout with continuous floating hover card and sr-only readout', () => {
    const html = renderToStaticMarkup(
      createElement(StatusMatrix, {
        title: 'Evaluation matrix',
        locale: 'en-US',
        footerLegend: false,
        sections: [{ id: 'main', columns: [{ id: 's1', label: 'Seed 1' }], rows: [{ id: 'alpha', label: 'Alpha' }] }],
        cells: [
          {
            id: 'c1',
            sectionId: 'main',
            rowId: 'alpha',
            columnId: 's1',
            lifecycle: 'complete',
            result: { kind: 'outcome', outcomeId: 'win' },
            detail: '14,200 ticks',
          },
        ],
        outcomes: { win: { label: 'Win', shortLabel: 'W', tone: 'positive' } },
        selected: 'c1',
      }),
    );

    assert.match(html, /data-mechane-hover-card=""/);
    assert.match(html, /data-status-matrix-readout=""/);
    assert.ok(html.includes('Alpha · Seed 1 · Win · 14,200 ticks'));
  });

  await test('enforces container-query layout, reduced-motion glide, and token-only styling', () => {
    const hoverCardSource = readFileSync(resolve(REPO_ROOT, 'packages/core/src/floating-hover-card.tsx'), 'utf8');
    const progressSource = readFileSync(resolve(REPO_ROOT, 'packages/feedback/src/run-progress-map.tsx'), 'utf8');

    assert.match(hoverCardSource, /LEAVE_GRACE_MS = 90/);
    assert.match(hoverCardSource, /transitionDuration: \{ default: '80ms', \[conditions\.reducedMotion\]: '0ms' \}/);
    assert.match(hoverCardSource, /createPortal/);
    assert.doesNotMatch(hoverCardSource, /#[0-9a-f]{3,8}/i);

    assert.match(progressSource, /containerType: 'inline-size'/);
    assert.match(progressSource, /@container \(max-width: 519px\)/);
    assert.match(progressSource, /minmax\(130px, 200px\) minmax\(0, 1fr\) auto/);
  });
});
