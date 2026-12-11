import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { OutcomeStripCell } from '../packages/charts/src/cells/index.ts';
import { StatusMatrix } from '../packages/charts/src/matrix/index.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

await describe('0.139.0 sharp architectural mechane box geometry on OutcomeStripCell and StatusMatrix', async () => {
  await test('OutcomeStripCell uses sharp 0px corners, zero-gap 10px hit targets, 1px seams, and colors.ink hover framing', () => {
    const html = renderToStaticMarkup(
      createElement(OutcomeStripCell, {
        kind: 'categorical',
        items: [
          { id: '1', state: 'positive', href: '/replays/1' },
          { id: '2', state: 'negative', href: '/replays/2' },
          { id: '3', state: 'complete', numericTone: 'above' },
        ],
      }),
    );

    assert.match(html, /data-mechane-outcome-strip="pips"/);
    assert.equal([...html.matchAll(/data-outcome-pip-visual=""/g)].length, 3);

    const source = readFileSync(resolve(REPO_ROOT, 'packages/core/src/outcome-strip-cell.tsx'), 'utf8');

    // Zero-gap hit targets with 1px visual seam and sharp 0px corners on pips & bar
    assert.match(source, /'width': 10,\s*\n\s*'height': 24,/);
    assert.match(source, /'paddingInlineStart': 0,\s*\n\s*'paddingInlineEnd': 1,/);
    assert.match(source, /pipHitLast: \{ width: 9, paddingInlineEnd: 0 \}/);
    assert.match(source, /'width': 9,\s*\n\s*'height': 16,\s*\n\s*'borderWidth': 0,\s*\n\s*'borderRadius': 0,/);
    assert.match(source, /'height': 10,\s*\n\s*'borderRadius': 0,/);
    // Crisp elevated ink hover framing + reduced-motion safe vertical lift
    assert.match(source, /pipItemActive: \{ zIndex: 2 \}/);
    assert.match(source, /boxShadow: `0 0 0 1px \$\{colors\.ink\}`/);
    assert.match(source, /transform: \{ default: 'scaleY\(1\.125\)', \[conditions\.reducedMotion\]: 'none' \}/);
    assert.doesNotMatch(source, /#[0-9a-f]{3,8}/i);
  });

  await test('StatusMatrix uses sharp 0px tiles and swatches, 0px cell seams, and elevated colors.ink hover framing', () => {
    const html = renderToStaticMarkup(
      createElement(StatusMatrix, {
        title: 'Head-to-Head matrix',
        locale: 'en-US',
        density: 'compact',
        sections: [
          {
            id: 'h2h',
            columns: [
              { id: 's1', label: 'S1' },
              { id: 's2', label: 'S2' },
            ],
            rows: [
              { id: 'alpha-light', label: 'Alpha', groupId: 'alpha', groupLabel: 'Alpha', subLabel: 'L' },
              { id: 'alpha-dark', label: 'Alpha', groupId: 'alpha', groupLabel: 'Alpha', subLabel: 'D' },
            ],
          },
        ],
        cells: [
          {
            id: 'c1',
            sectionId: 'h2h',
            rowId: 'alpha-light',
            columnId: 's1',
            lifecycle: 'complete',
            result: { kind: 'outcome', outcomeId: 'win' },
            href: '/replays/c1',
          },
          {
            id: 'c2',
            sectionId: 'h2h',
            rowId: 'alpha-light',
            columnId: 's2',
            lifecycle: 'complete',
            result: { kind: 'outcome', outcomeId: 'loss' },
            href: '/replays/c2',
          },
        ],
        outcomes: {
          win: { label: 'Win', shortLabel: 'W', tone: 'positive' },
          loss: { label: 'Loss', shortLabel: 'L', tone: 'negative' },
        },
      }),
    );

    assert.match(html, /data-cell-id="c1"/);
    assert.match(html, /data-cell-id="c2"/);

    const source = readFileSync(resolve(REPO_ROOT, 'packages/charts/src/matrix/status-matrix.tsx'), 'utf8');

    // Zero border-spacing and zero gridCell padding for zero hover dead zones
    assert.match(source, /borderSpacing: 0,/);
    assert.match(
      source,
      /gridCell: \{\s*\n\s*paddingBlockStart: 0,\s*\n\s*paddingBlockEnd: 0,\s*\n\s*paddingInlineStart: 0,\s*\n\s*paddingInlineEnd: 0,/,
    );
    // Sharp 0px tile & swatch corners, 1px surface seam, and elevated ink hover framing
    assert.match(source, /'zIndex': \{ 'default': 0, ':hover': 2, ':focus-visible': 2 \}/);
    assert.match(source, /'borderWidth': 0,\s*\n\s*'borderRadius': 0,/);
    assert.match(
      source,
      /'boxShadow': \{ 'default': `inset -1px -1px 0 \$\{colors\.surface\}`, ':hover': `0 0 0 1px \$\{colors\.ink\}` \}/,
    );
    assert.doesNotMatch(source, /radii\.sm/);
    assert.doesNotMatch(source, /#[0-9a-f]{3,8}/i);
  });
});
