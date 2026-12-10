import { transformSync } from '@swc/core';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { StagePipelineProps, StagePipelineStage, StagePipelineState } from '../packages/feedback/src/index.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

// Compile-time type contract checks (enforced by `pnpm run typecheck`)
const validStates: readonly StagePipelineState[] = ['pending', 'active', 'complete', 'failed', 'skipped'];

const validStageWithProgress: StagePipelineStage = {
  id: 'verify',
  label: 'Verify',
  state: 'active',
  detail: '8 / 12',
  progress: { value: 8, max: 12, label: '8 of 12 checks complete' },
};

const validPropsHorizontal: StagePipelineProps = {
  label: 'Release pipeline',
  stages: [validStageWithProgress],
  orientation: 'horizontal',
};

const validPropsVertical: StagePipelineProps = {
  label: 'Release pipeline',
  stages: [validStageWithProgress],
  orientation: 'vertical',
};

const invalidStageState: StagePipelineStage = {
  id: 'bad',
  label: 'Bad',
  // @ts-expect-error StagePipelineState rejects unknown state values
  state: 'unknown',
};

const invalidOrientation: StagePipelineProps = {
  label: 'Release pipeline',
  stages: [],
  // @ts-expect-error StagePipeline orientation accepts only horizontal or vertical
  orientation: 'diagonal',
};

export type StagePipelineTypeContracts = readonly [
  typeof validStates,
  typeof validStageWithProgress,
  typeof validPropsHorizontal,
  typeof validPropsVertical,
  typeof invalidStageState,
  typeof invalidOrientation,
];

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

const { StagePipeline } = await import('../packages/feedback/src/index.ts');

await describe('StagePipeline primitive', async () => {
  await test('renders ordered stages with aria-current only on active steps and zero aria-live spam', () => {
    const html = renderToStaticMarkup(
      createElement(StagePipeline, {
        label: 'Evaluation pipeline',
        stages: [
          { id: 'prep', label: 'Prepare', state: 'complete', detail: '12s' },
          { id: 'skip', label: 'Migrate', state: 'skipped', detail: 'No diff' },
          {
            id: 'eval-a',
            label: 'Shard A',
            state: 'active',
            detail: '8 / 12',
            progress: { value: 8, max: 12, label: '8 of 12 checks complete' },
          },
          { id: 'eval-b', label: 'Shard B', state: 'active', detail: '3 / 12' },
          { id: 'gate', label: 'Gate', state: 'failed', detail: 'Exit 1' },
          { id: 'ship', label: 'Ship', state: 'pending' },
        ],
      }),
    );

    assert.match(html, /<ol[^>]*aria-label="Evaluation pipeline"/);
    assert.match(html, /data-mechane-stage-pipeline=""/);
    assert.match(html, /data-orientation="horizontal"/);

    // Never emit aria-live so polling updates never spam screen readers
    assert.doesNotMatch(html, /aria-live=/);

    // aria-current="step" appears strictly on the two concurrent active stages
    const currentSteps = [...html.matchAll(/<li[^>]*aria-current="step"[^>]*>/g)];
    assert.equal(currentSteps.length, 2);
    assert.match(html, /<li[^>]*aria-current="step"[^>]*data-stage-id="eval-a"/);
    assert.match(html, /<li[^>]*aria-current="step"[^>]*data-stage-id="eval-b"/);
    assert.doesNotMatch(html, /<li[^>]*aria-current="step"[^>]*data-stage-id="prep"/);
    assert.doesNotMatch(html, /<li[^>]*aria-current="step"[^>]*data-stage-id="ship"/);

    // Every state exposes accessible status text (never color-only)
    for (const statusText of [', Complete', ', Skipped', ', Active', ', Failed', ', Pending']) {
      assert.ok(html.includes(statusText), `Expected accessible state text "${statusText}"`);
    }

    // Connectors appear between stages only (N - 1 = 5 connectors for 6 stages)
    const connectors = [...html.matchAll(/data-stage-connector=""/g)];
    assert.equal(connectors.length, 5);

    // Detail caption renders without duplicating progress.label when detail is supplied
    assert.ok(html.includes('8 / 12'));
    assert.match(
      html,
      /role="progressbar"[^>]*aria-label="8 of 12 checks complete"[^>]*aria-valuemin="0"[^>]*aria-valuemax="12"[^>]*aria-valuenow="8"/,
    );
  });

  await test('falls back to progress.label when detail is omitted and clamps invalid progress bounds safely', () => {
    const html = renderToStaticMarkup(
      createElement(StagePipeline, {
        label: 'Bounds check',
        orientation: 'vertical',
        stages: [
          { id: 'over', label: 'Over max', state: 'active', progress: { value: 25, max: 10, label: '10 / 10 capped' } },
          {
            id: 'invalid',
            label: 'Zero max',
            state: 'pending',
            progress: { value: 3, max: 0, label: 'Progress unavailable' },
          },
        ],
      }),
    );

    assert.match(html, /data-orientation="vertical"/);
    assert.ok(html.includes('10 / 10 capped'));
    assert.match(
      html,
      /role="progressbar"[^>]*aria-label="10 \/ 10 capped"[^>]*aria-valuemin="0"[^>]*aria-valuemax="10"[^>]*aria-valuenow="10"/,
    );
    // Invalid max <= 0 omits aria-valuenow and aria-valuemax rather than emitting NaN
    assert.match(html, /role="progressbar"[^>]*aria-label="Progress unavailable"[^>]*aria-valuemin="0"/);
    assert.doesNotMatch(html, /NaN/);
  });

  await test('handles empty and single-stage lists without dangling connectors', () => {
    const emptyHtml = renderToStaticMarkup(createElement(StagePipeline, { label: 'Empty pipeline', stages: [] }));
    assert.match(emptyHtml, /<ol[^>]*aria-label="Empty pipeline"/);
    assert.doesNotMatch(emptyHtml, /<li/);

    const singleHtml = renderToStaticMarkup(
      createElement(StagePipeline, {
        label: 'Single step',
        stages: [{ id: 'only', label: 'Only step', state: 'complete', detail: '2s' }],
      }),
    );
    assert.match(singleHtml, /data-stage-id="only"/);
    assert.doesNotMatch(singleHtml, /data-stage-connector=""/);
  });

  await test('enforces reduced-motion, responsive collapse, tabular numerals, and zero unsafe imports', () => {
    const source = readFileSync(resolve(REPO_ROOT, 'packages/feedback/src/stage-pipeline.tsx'), 'utf8');
    const feedbackIndex = readFileSync(resolve(REPO_ROOT, 'packages/feedback/src/index.ts'), 'utf8');

    assert.match(source, /\[conditions\.reducedMotion\]: 'none'/);
    assert.match(source, /\[conditions\.compactText\]/);
    assert.match(source, /fontVariantNumeric: 'tabular-nums'/);
    assert.match(source, /fontFamily: typography\.monoFamily/);
    assert.doesNotMatch(source, /aria-live/);
    assert.doesNotMatch(source, /\/unsafe/);
    assert.match(feedbackIndex, /export \{ StagePipeline \} from '\.\/stage-pipeline\.tsx';/);
  });
});

loaderHook.deregister();
