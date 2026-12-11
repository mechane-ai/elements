import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StatusMatrix } from '../packages/charts/src/matrix/index.ts';
import { RunProgressMap } from '../packages/feedback/src/index.ts';
import type { RunProgressItem } from '../packages/feedback/src/index.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

export type DenseProgressTooltips01370TypeContracts = readonly [RunProgressItem];

await describe('0.137.0 continuous floating hover cards on RunProgressMap and StatusMatrix', async () => {
  await test('RunProgressMap replaces visible bottom readout with continuous floating hover card and sr-only readout', () => {
    const items: readonly RunProgressItem[] = [
      {
        id: 't1',
        label: 'Seed 1',
        state: 'positive',
        href: '/matches/t1',
        tooltipTitle: 'Alpha · Seed 1',
        tooltipDetail: 'Win · 14,200 ticks',
      },
      { id: 't2', label: 'Seed 2', state: 'running', detail: 'Tick 4,100' },
    ];

    const html = renderToStaticMarkup(createElement(RunProgressMap, { title: 'Run progress', plannedTotal: 2, items }));

    assert.match(html, /data-regime="tiles"/);
    assert.match(html, /data-mechane-hover-card=""/);
    assert.match(html, /data-run-progress-readout=""/);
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

  await test('enforces grace-timer glide, reduced-motion, and token-only styling on FloatingHoverCard', () => {
    const hoverCardSource = readFileSync(resolve(REPO_ROOT, 'packages/core/src/floating-hover-card.tsx'), 'utf8');

    assert.match(hoverCardSource, /LEAVE_GRACE_MS = 90/);
    assert.match(hoverCardSource, /transitionDuration: \{ default: '80ms', \[conditions\.reducedMotion\]: '0ms' \}/);
    assert.match(hoverCardSource, /createPortal/);
    assert.doesNotMatch(hoverCardSource, /#[0-9a-f]{3,8}/i);
  });
});
