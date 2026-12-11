import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { freeLabelSpot, labelBox } from '../packages/charts/src/plot/label-place.ts';
import { CurveChart } from '../packages/charts/src/trend/curve-chart.tsx';
import { columnGeometry } from '../packages/collections/src/data-table-geometry.ts';
import { Badge } from '../packages/core/src/text.tsx';

const REPO_ROOT = resolve(import.meta.dirname, '..');

await describe('0.140.1 SidebarSwitcher closeOnSelect, Badge sizing, and CurveChart marker collision', async () => {
  await test('SidebarSwitcher passes closeOnSelect on Menu.RadioItem so scope switches dismiss the menu', () => {
    const source = readFileSync(resolve(REPO_ROOT, 'packages/layout/src/sidebar.tsx'), 'utf8');

    assert.match(source, /<Menu\.RadioItem\s+key=\{option\.value\}\s+value=\{option\.value\}\s+closeOnSelect\s*>/);
  });

  await test('DataTable status role reserves enough width for pills and Badge keeps label overflow contained', () => {
    assert.ok(columnGeometry.status.minimumWidth >= 144);

    const html = renderToStaticMarkup(createElement(Badge, { tone: 'positive' }, 'Head-to-head'));

    assert.match(html, /data-mechane-badge=""/);
    assert.match(html, /Head-to-head/);

    const textSource = readFileSync(resolve(REPO_ROOT, 'packages/core/src/text.tsx'), 'utf8');

    assert.match(textSource, /badgeLabel:\s*\{[^}]*overflow:\s*'hidden'[^}]*textOverflow:\s*'ellipsis'/);
  });

  await test('freeLabelSpot omits colliding labels when allowCollision is false', () => {
    const firstSpot = { x: 100, y: 20, anchor: 'start' as const, text: 'Alpha 97.2%' };
    const secondSpot = { x: 102, y: 20, anchor: 'start' as const, text: 'Beta 97.9%' };
    const taken = [labelBox(firstSpot)];

    const kept = freeLabelSpot({ spots: [secondSpot], lines: [], taken, allowCollision: true });
    const omitted = freeLabelSpot({ spots: [secondSpot], lines: [], taken, allowCollision: false });

    assert.deepEqual(kept, secondSpot);
    assert.equal(omitted, undefined);
  });

  await test('CurveChart prevents overlapping marker labels when adjacent markers crowd the same x range', () => {
    const html = renderToStaticMarkup(
      createElement(CurveChart, {
        title: 'Score progression',
        locale: 'en-US',
        x: { label: 'Run', domain: [1, 10], format: (n: number) => String(n) },
        y: { label: 'Score', domain: [0, 1], format: (n: number) => `${Math.round(n * 100)}%` },
        series: [
          {
            id: 'score',
            label: 'Score',
            points: [
              { x: 1, y: 0.1 },
              { x: 5, y: 0.5 },
              { x: 10, y: 0.9 },
            ],
          },
        ],
        markers: [
          { x: 3, label: 'Alpha Entrant · 73.8%' },
          { x: 3.1, label: 'Beta Entrant · 81.0%' },
          { x: 3.2, label: 'Gamma Entrant · 85.4%' },
          { x: 3.3, label: 'Delta Entrant · 91.2%' },
          { x: 3.4, label: 'Epsilon Entrant · 95.0%' },
        ],
      }),
    );

    const renderedLabels = [
      'Alpha Entrant · 73.8%',
      'Beta Entrant · 81.0%',
      'Gamma Entrant · 85.4%',
      'Delta Entrant · 91.2%',
      'Epsilon Entrant · 95.0%',
    ].filter((label) => html.includes(label));

    // At most 4 corners (top-right, top-left, bottom-right, bottom-left) exist around x≈3; a 5th crowded label must be omitted
    assert.ok(renderedLabels.length >= 1, 'at least one clean marker label should render');
    assert.ok(
      renderedLabels.length < 5,
      `expected crowded overlapping marker label to be omitted, got ${renderedLabels.length}`,
    );
  });
});
