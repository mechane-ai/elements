import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type {
  RunProgressCohort,
  RunProgressItem,
  RunProgressMapProps,
  RunProgressRegime,
} from '../packages/feedback/src/index.ts';
import { verifyMechaneDocument } from '../packages/verify/src/index.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

const { RunProgressMap, resolveRunProgressRegime } = await import('../packages/feedback/src/index.ts');

// Compile-time type contract check
const regimes: readonly RunProgressRegime[] = ['tiles', 'packed', 'cohorts'];
const invalidStateItem: RunProgressItem = {
  id: 'bad',
  label: 'Bad',
  // @ts-expect-error RunProgressItemState rejects unknown state values
  state: 'unknown',
};

const invalidAsyncNavigateItem: RunProgressItem = {
  id: 'bad-nav',
  label: 'Bad nav',
  state: 'complete',
  href: '/jobs/1',
  // @ts-expect-error RunProgressItem.onNavigate requires SyncVoid
  onNavigate: async () => {},
};

const invalidAsyncNavigateCohort: RunProgressCohort = {
  id: 'bad-cohort-nav',
  label: 'Bad cohort',
  planned: 100,
  completed: 50,
  errors: 0,
  running: 10,
  queued: 40,
  href: '/jobs',
  // @ts-expect-error RunProgressCohort.onNavigate requires SyncVoid
  onNavigate: async () => {},
};

export type RunProgressMapTypeContracts = readonly [
  typeof regimes,
  typeof invalidStateItem,
  typeof invalidAsyncNavigateItem,
  typeof invalidAsyncNavigateCohort,
  RunProgressMapProps,
];

function buildMockDocument(html: string): Document {
  interface NodeLike {
    readonly tagName: string;
    readonly attributes: Map<string, string>;
    readonly dataset: Record<string, string>;
    readonly children: NodeLike[];
    parentElement: NodeLike | null;
    textContent: string;
    getAttribute(name: string): string | null;
    hasAttribute(name: string): boolean;
    matches(selector: string): boolean;
    closest(selector: string): NodeLike | null;
    querySelector(selector: string): NodeLike | null;
    querySelectorAll(selector: string): NodeLike[];
  }

  function matchesSimple(node: NodeLike, selector: string): boolean {
    const trimmed = selector.trim();
    const tagMatch = /^[a-z][a-z0-9-]*/i.exec(trimmed);
    if (tagMatch !== null && node.tagName !== tagMatch[0].toLowerCase()) return false;
    let rest = tagMatch === null ? trimmed : trimmed.slice(tagMatch[0].length);
    while (rest.length > 0) {
      const attrMatch = /^\[([a-z0-9-]+)(?:="([^"]*)")?\]/i.exec(rest);
      if (attrMatch === null) return false;
      const name = attrMatch[1];
      if (name === undefined) return false;
      const actual = node.getAttribute(name);
      if (actual === null) return false;
      if (attrMatch[2] !== undefined && actual !== attrMatch[2]) return false;
      rest = rest.slice(attrMatch[0].length);
    }
    return true;
  }

  function matchesCompound(node: NodeLike, selector: string): boolean {
    const parts = selector.trim().split(/\s+/);
    const last = parts.at(-1);
    if (last === undefined || !matchesSimple(node, last)) return false;
    let ancestor = node.parentElement;
    for (let i = parts.length - 2; i >= 0; i -= 1) {
      const part = parts[i];
      if (part === undefined) return false;
      while (ancestor !== null && !matchesSimple(ancestor, part)) ancestor = ancestor.parentElement;
      if (ancestor === null) return false;
      ancestor = ancestor.parentElement;
    }
    return true;
  }

  function createNode(tag: string, attrs: Map<string, string>): NodeLike {
    const dataset: Record<string, string> = {};
    for (const [k, v] of attrs) {
      if (k.startsWith('data-')) {
        dataset[k.slice(5).replaceAll(/-([a-z])/g, (_, ch: string) => ch.toUpperCase())] = v;
      }
    }
    const node: NodeLike = {
      tagName: tag.toLowerCase(),
      attributes: attrs,
      dataset,
      children: [],
      parentElement: null,
      textContent: '',
      getAttribute: (name: string) => attrs.get(name) ?? null,
      hasAttribute: (name: string) => attrs.has(name),
      matches: (selector: string) => selector.split(',').some((part) => matchesCompound(node, part)),
      closest(selector: string) {
        let cur: NodeLike | null = node;
        while (cur !== null) {
          if (cur.matches(selector)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelector: (selector: string) => node.querySelectorAll(selector)[0] ?? null,
      querySelectorAll(selector: string) {
        const out: NodeLike[] = [];
        function walk(cur: NodeLike): void {
          for (const child of cur.children) {
            if (child.matches(selector)) out.push(child);
            walk(child);
          }
        }
        walk(node);
        return out;
      },
    };
    return node;
  }

  const root = createNode('body', new Map());
  const stack: NodeLike[] = [root];
  for (const match of html.matchAll(/<(\/?)([a-z][a-z0-9-]*)([^>]*?)(\/?)>|([^<]+)/gi)) {
    const [, closing, tag, rawAttrs, selfClosing, text] = match;
    const parent = stack.at(-1) ?? root;
    if (text !== undefined) {
      parent.textContent += text;
      continue;
    }
    if (tag === undefined) continue;
    if (closing === '/') {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const attrs = new Map<string, string>();
    for (const a of (rawAttrs ?? '').matchAll(/([a-z0-9:-]+)(?:="([^"]*)")?/gi)) {
      if (a[1] !== undefined) attrs.set(a[1], a[2] ?? '');
    }
    const node = createNode(tag, attrs);
    node.parentElement = parent;
    parent.children.push(node);
    if (selfClosing !== '/') stack.push(node);
  }

  return {
    body: root,
    querySelector: (s: string) => root.querySelector(s),
    querySelectorAll: (s: string) => root.querySelectorAll(s),
  } as unknown as Document;
}

await describe('RunProgressMap primitive', async () => {
  await test('selects deterministic scale regimes at exact boundary thresholds', () => {
    assert.equal(resolveRunProgressRegime(1), 'tiles');
    assert.equal(resolveRunProgressRegime(12), 'tiles');
    assert.equal(resolveRunProgressRegime(13), 'packed');
    assert.equal(resolveRunProgressRegime(96), 'packed');
    assert.equal(resolveRunProgressRegime(97), 'cohorts');
    assert.equal(resolveRunProgressRegime(1000), 'cohorts');
  });

  await test('renders tiles regime (<= 12) with anchor links and fixed-height readout', () => {
    const items: readonly RunProgressItem[] = [
      {
        id: 'j1',
        label: 'Seed 1 · Light',
        secondary: 'Baseline',
        state: 'positive',
        shortLabel: 'W',
        href: '/jobs/j1',
        detail: '16,441 ticks',
      },
      {
        id: 'j2',
        label: 'Seed 1 · Dark',
        secondary: 'Baseline',
        state: 'running',
        shortLabel: '●',
        detail: 'Tick 4,180',
      },
      { id: 'j3', label: 'Seed 2 · Light', state: 'failed', shortLabel: '×', href: '/jobs/j3' },
      { id: 'j4', label: 'Seed 2 · Dark', state: 'queued', shortLabel: '○' },
    ];

    const html = renderToStaticMarkup(
      createElement(RunProgressMap, { title: 'Small eval run', plannedTotal: 4, items }),
    );

    assert.match(html, /data-mechane-run-progress-map=""/);
    assert.match(html, /data-regime="tiles"/);
    assert.match(html, /data-run-progress-tiles=""/);
    assert.match(html, /<a[^>]*href="\/jobs\/j1"/);
    assert.match(html, /<a[^>]*href="\/jobs\/j3"/);
    assert.match(html, /data-run-progress-readout=""/);
    assert.ok(html.includes('1 / 4 done'));
    assert.ok(html.includes('1 active'));
    assert.ok(html.includes('1 error'));
    assert.doesNotMatch(html, /aria-live=/);
  });

  await test('renders packed 12-column square regime (13–96) with locked planned geometry and anchor links', () => {
    const items: readonly RunProgressItem[] = Array.from({ length: 10 }, (_, idx) => ({
      id: `m-${idx + 1}`,
      label: `Match ${idx + 1}`,
      state: idx < 6 ? 'positive' : idx < 9 ? 'running' : 'failed',
      shortLabel: idx < 6 ? 'W' : idx < 9 ? '●' : '×',
      href: idx < 6 ? `/jobs/m-${idx + 1}` : undefined,
    }));

    const html = renderToStaticMarkup(
      createElement(RunProgressMap, { title: 'Medium eval run', plannedTotal: 48, items }),
    );

    assert.match(html, /data-regime="packed"/);
    assert.match(html, /data-run-progress-packed=""/);
    assert.match(html, /data-run-progress-readout=""/);
    // All 48 planned squares are materialized from t = 0 so geometry never jumps mid-run
    assert.equal([...html.matchAll(/data-item-id="/g)].length, 48);
    assert.match(html, /<a[^>]*href="\/jobs\/m-1"/);
    assert.ok(html.includes('6 / 48 done'));
  });

  await test('renders cohorts regime (97+) capped at 6 rows with sub-pixel error visibility at 1 / 1,000 scale', () => {
    const cohorts: readonly RunProgressCohort[] = Array.from({ length: 8 }, (_, idx) => ({
      id: `cohort-${idx + 1}`,
      label: `Cohort ${idx + 1}`,
      planned: 1000,
      completed: 800,
      errors: idx === 0 ? 1 : 0,
      running: 50,
      queued: 149,
      positive: 500,
      negative: 250,
      neutral: 50,
      href: `/jobs?cohort=cohort-${idx + 1}`,
    }));

    const html = renderToStaticMarkup(
      createElement(RunProgressMap, { title: 'Large sweep', plannedTotal: 8000, cohorts }),
    );

    assert.match(html, /data-regime="cohorts"/);
    assert.match(html, /data-run-progress-cohorts=""/);
    // Bounded to 6 cohort rows for 1-screen Overview height
    assert.equal([...html.matchAll(/data-cohort-id="/g)].length, 6);
    assert.match(html, /<a[^>]*href="\/jobs\?cohort=cohort-1"/);
    // 1 error out of 1,000 renders both explicit error strip segment and explicit count
    assert.match(html, /data-cohort-error-segment=""/);
    assert.match(html, /data-cohort-error-count=""[^>]*>1 error<\/span>/);
  });

  await test('passes verifyMechaneDocument and enforces reduced-motion, token-only styling, and zero fallback framing', () => {
    const html = renderToStaticMarkup(
      createElement(RunProgressMap, {
        title: 'Verification run map',
        plannedTotal: 24,
        items: [{ id: 'j1', label: 'Job 1', state: 'positive', shortLabel: 'W', href: '/jobs/j1' }],
      }),
    );

    const doc = buildMockDocument(`<main><div data-mechane-bleed="inset">${html}</div></main>`);
    const report = verifyMechaneDocument(doc);
    assert.deepEqual(report.violations, []);

    const source = readFileSync(resolve(REPO_ROOT, 'packages/feedback/src/run-progress-map.tsx'), 'utf8');
    assert.match(source, /isCurrentPageClick/);
    assert.match(source, /\[conditions\.reducedMotion\]: 'none'/);
    assert.match(source, /fontVariantNumeric: 'tabular-nums'/);
    assert.match(source, /flexShrink: 0/);
    assert.match(source, /minWidth: 4/);
    assert.doesNotMatch(source, /fallback/i);
    assert.doesNotMatch(source, /#[0-9a-f]{3,8}/i);
    assert.doesNotMatch(source, /\/unsafe/);
  });

  await test('aggregates items into a cohort for large runs without cohorts, never drops mismatched items, uses ↻ for retrying, and guards nonfinite counts', () => {
    // 1. Large run (>= 97) with items only (no cohorts) synthesizes an aggregate cohort
    const largeItems: readonly RunProgressItem[] = Array.from({ length: 105 }, (_, index) => ({
      id: `job-${index + 1}`,
      label: `Job ${index + 1}`,
      state: index === 104 ? 'failed' : index < 80 ? 'positive' : 'queued',
    }));

    const largeItemsOnlyHtml = renderToStaticMarkup(
      createElement(RunProgressMap, { title: 'Large item-only sweep', plannedTotal: 100, items: largeItems }),
    );

    assert.match(largeItemsOnlyHtml, /data-regime="cohorts"/);
    assert.match(largeItemsOnlyHtml, /data-run-progress-cohorts=""/);
    assert.match(largeItemsOnlyHtml, /data-cohort-id="all-jobs"/);
    assert.match(largeItemsOnlyHtml, /data-cohort-error-segment=""/);
    assert.ok(largeItemsOnlyHtml.includes('1 error'));
    assert.ok(largeItemsOnlyHtml.includes('80 / 105 done'));

    // 2. Plan mismatch (items.length > plannedTotal) promotes regime instead of slicing off failed items
    const overflowItems: readonly RunProgressItem[] = Array.from({ length: 14 }, (_, index) => ({
      id: `ov-${index + 1}`,
      label: `Job ${index + 1}`,
      state: index === 13 ? 'retrying' : 'complete',
    }));

    const overflowHtml = renderToStaticMarkup(
      createElement(RunProgressMap, { title: 'Under-reported plan', plannedTotal: 8, items: overflowItems }),
    );

    assert.match(overflowHtml, /data-regime="packed"/);
    assert.equal([...overflowHtml.matchAll(/data-item-id="/g)].length, 14);
    assert.ok(overflowHtml.includes('>↻</span>'));

    // 3. Nonfinite / negative counts render explicit invalid state without NaN or Infinity
    const invalidHtml = renderToStaticMarkup(
      createElement(RunProgressMap, { title: 'Bad counts', plannedTotal: Number.NaN }),
    );

    assert.match(invalidHtml, /data-run-progress-invalid=""/);
    assert.doesNotMatch(invalidHtml, /NaN|Infinity/);

    const negativeSummaryHtml = renderToStaticMarkup(
      createElement(RunProgressMap, {
        title: 'Negative summary',
        plannedTotal: 10,
        summary: { completed: 5, errors: -1, running: 0, queued: 5 },
      }),
    );

    assert.match(negativeSummaryHtml, /data-run-progress-invalid=""/);
  });

  await test('omits zero-count chips and suppresses redundant N / N done summary on completed 0-error runs', () => {
    // Completed 0-error run with hideTitle={true} and no completeSummary reserves header height (zero-CLS)
    const hiddenTitleCompleteHtml = renderToStaticMarkup(
      createElement(RunProgressMap, {
        title: 'Hidden title complete run',
        hideTitle: true,
        plannedTotal: 2,
        items: [
          { id: 'h1', label: 'Job 1', state: 'complete' },
          { id: 'h2', label: 'Job 2', state: 'complete' },
        ],
      }),
    );
    assert.match(hiddenTitleCompleteHtml, /data-run-progress-header-reserved=""/);
    assert.doesNotMatch(hiddenTitleCompleteHtml, /data-run-progress-summary=""/);
    assert.doesNotMatch(hiddenTitleCompleteHtml, /2 \/ 2 done/);
    assert.doesNotMatch(hiddenTitleCompleteHtml, /0 active|0 queued|0 errors/);

    // Completed 0-error flat run WITH completeSummary renders the quiet completion summary cleanly
    const completeSummaryHtml = renderToStaticMarkup(
      createElement(RunProgressMap, {
        title: 'Evaluation overview',
        plannedTotal: 2,
        items: [
          { id: 'c1', label: 'Job 1', state: 'complete' },
          { id: 'c2', label: 'Job 2', state: 'complete' },
        ],
        completeSummary: 'All 2 jobs complete',
      }),
    );
    assert.match(completeSummaryHtml, /data-run-progress-complete-summary=""[^>]*>All 2 jobs complete<\/li>/);
    assert.doesNotMatch(completeSummaryHtml, /2 \/ 2 done/);

    // Incomplete flat run omits zero-count chips (no 0 active / 0 errors when only done + queued)
    const partialNoErrorsHtml = renderToStaticMarkup(
      createElement(RunProgressMap, {
        title: 'Partial run',
        plannedTotal: 4,
        items: [
          { id: 'p1', label: 'Job 1', state: 'complete' },
          { id: 'p2', label: 'Job 2', state: 'queued' },
        ],
      }),
    );
    assert.ok(partialNoErrorsHtml.includes('1 / 4 done'));
    assert.ok(partialNoErrorsHtml.includes('3 queued'));
    assert.doesNotMatch(partialNoErrorsHtml, /0 active|0 errors/);
  });
});
