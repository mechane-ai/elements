import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { BenchmarkCellProps } from '../packages/charts/src/cells/index.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

const { BenchmarkCell } = await import('../packages/charts/src/cells/index.ts');

export type BenchmarkCellTypeContracts = readonly [BenchmarkCellProps];

const percent = { style: 'percent', maximumFractionDigits: 1 } as const;

await describe('BenchmarkCell primitive', async () => {
  await test('renders formatted value, 72x14 track, signed positive/negative direction, delta, and rank', () => {
    const positiveHtml = renderToStaticMarkup(
      createElement(BenchmarkCell, {
        value: 0.784,
        min: 0.52,
        max: 0.86,
        baseline: 0.758,
        poolSize: 7,
        deltaLabel: '+2.6 pp',
        rankLabel: '#2/7',
        locale: 'en-US',
        format: percent,
      }),
    );

    assert.match(positiveHtml, /data-mechane-benchmark-cell="compared"/);
    assert.match(positiveHtml, /data-benchmark-track=""/);
    assert.match(positiveHtml, /data-benchmark-baseline=""/);
    assert.match(positiveHtml, /data-benchmark-dot=""[^>]*data-benchmark-direction="positive"/);
    assert.ok(positiveHtml.includes('78.4%'));
    assert.ok(positiveHtml.includes('+2.6 pp'));
    assert.ok(positiveHtml.includes('#2/7'));

    const negativeHtml = renderToStaticMarkup(
      createElement(BenchmarkCell, {
        value: 0.68,
        min: 0.52,
        max: 0.86,
        baseline: 0.758,
        poolSize: 7,
        deltaLabel: '-7.8 pp',
        rankLabel: '#5/7',
        locale: 'en-US',
        format: percent,
      }),
    );

    assert.match(negativeHtml, /data-benchmark-dot=""[^>]*data-benchmark-direction="negative"/);
    assert.ok(negativeHtml.includes('68%'));
    assert.ok(negativeHtml.includes('-7.8 pp'));
    assert.ok(negativeHtml.includes('#5/7'));
  });

  await test('handles tied min === max, poolSize < 2, missing null value, custom ariaLabel, and non-finite guards', () => {
    // All tied (min === max): centered dot on baseline tick, neutral direction, zero divide-by-zero
    const tiedHtml = renderToStaticMarkup(
      createElement(BenchmarkCell, {
        value: 0.75,
        min: 0.75,
        max: 0.75,
        baseline: 0.75,
        poolSize: 4,
        deltaLabel: '0.0 pp',
        rankLabel: '#1/4',
        locale: 'en-US',
        format: percent,
      }),
    );

    assert.match(tiedHtml, /data-mechane-benchmark-cell="compared"/);
    assert.match(tiedHtml, /data-benchmark-dot=""[^>]*data-benchmark-direction="neutral"/);
    assert.doesNotMatch(tiedHtml, /NaN|Infinity/);

    // poolSize < 2 omits track and delta cleanly
    const soloHtml = renderToStaticMarkup(
      createElement(BenchmarkCell, {
        value: 0.71,
        min: 0.71,
        max: 0.71,
        baseline: 0.71,
        poolSize: 1,
        deltaLabel: '+0.0 pp',
        locale: 'en-US',
        format: percent,
      }),
    );

    assert.match(soloHtml, /data-mechane-benchmark-cell="solo"/);
    assert.ok(soloHtml.includes('71%'));
    assert.doesNotMatch(soloHtml, /data-benchmark-track=""/);
    assert.doesNotMatch(soloHtml, /\+0\.0 pp/);

    // Missing value renders Unavailable with no track
    const missingHtml = renderToStaticMarkup(
      createElement(BenchmarkCell, {
        value: null,
        min: 0.5,
        max: 0.9,
        baseline: 0.7,
        poolSize: 5,
        locale: 'en-US',
        format: percent,
      }),
    );

    assert.match(missingHtml, /data-mechane-benchmark-cell="missing"/);
    assert.ok(missingHtml.includes('Unavailable'));
    assert.doesNotMatch(missingHtml, /data-benchmark-track=""/);

    // Custom ariaLabel overrides screen-reader summary
    const ariaHtml = renderToStaticMarkup(
      createElement(BenchmarkCell, {
        value: 0.8,
        min: 0.5,
        max: 0.9,
        baseline: 0.7,
        poolSize: 5,
        locale: 'en-US',
        format: percent,
        ariaLabel: '80% score, 10 points above pool average',
      }),
    );

    assert.ok(ariaHtml.includes('80% score, 10 points above pool average'));

    // Non-finite values and inverted bounds render Invalid value cleanly
    const nanHtml = renderToStaticMarkup(
      createElement(BenchmarkCell, {
        value: Number.NaN,
        min: 0.5,
        max: 0.9,
        baseline: 0.7,
        locale: 'en-US',
        format: percent,
      }),
    );
    assert.match(nanHtml, /data-mechane-benchmark-cell="invalid"/);
    assert.ok(nanHtml.includes('Invalid value'));
    assert.doesNotMatch(nanHtml, /NaN|Infinity/);

    const invertedHtml = renderToStaticMarkup(
      createElement(BenchmarkCell, { value: 0.7, min: 0.9, max: 0.5, baseline: 0.7, locale: 'en-US', format: percent }),
    );
    assert.match(invertedHtml, /data-mechane-benchmark-cell="invalid"/);

    const badPoolHtml = renderToStaticMarkup(
      createElement(BenchmarkCell, {
        value: 0.7,
        min: 0.5,
        max: 0.9,
        baseline: 0.7,
        poolSize: -2,
        locale: 'en-US',
        format: percent,
      }),
    );
    assert.match(badPoolHtml, /data-mechane-benchmark-cell="invalid"/);

    const source = readFileSync(resolve(REPO_ROOT, 'packages/core/src/benchmark-cell.tsx'), 'utf8');
    assert.match(source, /fontVariantNumeric: 'tabular-nums'/);
    assert.match(source, /minWidth: '5ch'/);
    assert.match(source, /minWidth: '7ch'/);
    assert.match(source, /minWidth: '4ch'/);
    assert.match(source, /textAlign: 'end'/);
    assert.doesNotMatch(source, /#[0-9a-f]{3,8}/i);
    assert.doesNotMatch(source, /\/unsafe/);
  });
});
