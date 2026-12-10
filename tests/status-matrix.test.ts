import { transformSync } from '@swc/core';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type {
  StatusMatrixCell,
  StatusMatrixOutcome,
  StatusMatrixProps,
  StatusMatrixSection,
} from '../packages/charts/src/matrix/index.ts';
import { verifyMechaneDocument } from '../packages/verify/src/index.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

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

const { StatusMatrix, resolveStatusMatrixNavigation } = await import('../packages/charts/src/matrix/index.ts');
const { ChartHeaderOwnerContext } = await import('../packages/foundations/src/tab-sole-surface-context.tsx');

// Compile-time type contract check (enforced by `pnpm run typecheck`)
const validOutcomes: Readonly<Record<string, StatusMatrixOutcome>> = {
  win: { label: 'Win', shortLabel: 'W', tone: 'positive' },
  loss: { label: 'Loss', shortLabel: 'L', tone: 'negative' },
  draw: { label: 'Draw', shortLabel: 'D', tone: 'neutral' },
};

const invalidLifecycleCell: StatusMatrixCell = {
  id: 'bad',
  rowId: 'r1',
  columnId: 'c1',
  // @ts-expect-error StatusMatrixLifecycle rejects unknown lifecycle names
  lifecycle: 'paused',
};

const invalidAsyncNavigateCell: StatusMatrixCell = {
  id: 'bad-nav',
  rowId: 'r1',
  columnId: 'c1',
  lifecycle: 'complete',
  href: '/matches/1',
  // @ts-expect-error StatusMatrixCell.onNavigate requires SyncVoid (rejects async Promise return)
  onNavigate: async () => {},
};

export type StatusMatrixTypeContracts = readonly [
  typeof validOutcomes,
  typeof invalidLifecycleCell,
  typeof invalidAsyncNavigateCell,
  StatusMatrixProps,
];

function buildMockDocumentFromHtml(html: string): Document {
  const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source']);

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

    if (tagMatch !== null && node.tagName !== tagMatch[0].toLowerCase()) {
      return false;
    }

    let rest = tagMatch === null ? trimmed : trimmed.slice(tagMatch[0].length);

    while (rest.length > 0) {
      const attrMatch = /^\[([a-z0-9-]+)(?:="([^"]*)")?\]/i.exec(rest);

      if (attrMatch === null) {
        return false;
      }

      const name = attrMatch[1];
      const expected = attrMatch[2];

      if (name === undefined) {
        return false;
      }

      const actual = node.getAttribute(name);

      if (actual === null) {
        return false;
      }

      if (expected !== undefined && actual !== expected) {
        return false;
      }

      rest = rest.slice(attrMatch[0].length);
    }

    return true;
  }

  function matchesCompound(node: NodeLike, selector: string): boolean {
    const parts = selector.trim().split(/\s+/);
    const last = parts.at(-1);

    if (last === undefined || !matchesSimple(node, last)) {
      return false;
    }

    let ancestor = node.parentElement;

    for (let index = parts.length - 2; index >= 0; index -= 1) {
      const part = parts[index];

      if (part === undefined) {
        return false;
      }

      while (ancestor !== null && !matchesSimple(ancestor, part)) {
        ancestor = ancestor.parentElement;
      }

      if (ancestor === null) {
        return false;
      }

      ancestor = ancestor.parentElement;
    }

    return true;
  }

  function createNode(tag: string, attrs: Map<string, string>): NodeLike {
    const dataset: Record<string, string> = {};

    for (const [key, value] of attrs) {
      if (key.startsWith('data-')) {
        const camel = key.slice(5).replaceAll(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
        dataset[camel] = value;
      }
    }

    const node: NodeLike = {
      tagName: tag.toLowerCase(),
      attributes: attrs,
      dataset,
      children: [],
      parentElement: null,
      textContent: '',
      getAttribute(name: string) {
        return attrs.get(name) ?? null;
      },
      hasAttribute(name: string) {
        return attrs.has(name);
      },
      matches(selector: string) {
        return selector.split(',').some((part) => matchesCompound(node, part));
      },
      closest(selector: string) {
        let current: NodeLike | null = node;

        while (current !== null) {
          if (current.matches(selector)) {
            return current;
          }

          current = current.parentElement;
        }

        return null;
      },
      querySelector(selector: string) {
        return node.querySelectorAll(selector)[0] ?? null;
      },
      querySelectorAll(selector: string) {
        const results: NodeLike[] = [];

        function walk(current: NodeLike): void {
          for (const child of current.children) {
            if (child.matches(selector)) {
              results.push(child);
            }

            walk(child);
          }
        }

        walk(node);
        return results;
      },
    };

    return node;
  }

  const root = createNode('body', new Map());
  const stack: NodeLike[] = [root];
  const tokenRe = /<(\/?)([a-z][a-z0-9-]*)([^>]*?)(\/?)>|([^<]+)/gi;

  for (const match of html.matchAll(tokenRe)) {
    const [, closingSlash, tagName, rawAttrs, selfClosing, text] = match;
    const parent = stack.at(-1) ?? root;

    if (text !== undefined) {
      for (const ancestor of stack) {
        ancestor.textContent += text;
      }
      continue;
    }

    if (tagName === undefined) {
      continue;
    }

    const lower = tagName.toLowerCase();

    if (closingSlash === '/') {
      if (stack.length > 1) {
        stack.pop();
      }
      continue;
    }

    const attrs = new Map<string, string>();
    const attrRe = /([a-z0-9:-]+)(?:="([^"]*)")?/gi;

    for (const attrMatch of (rawAttrs ?? '').matchAll(attrRe)) {
      const attrName = attrMatch[1];

      if (attrName !== undefined) {
        attrs.set(attrName, attrMatch[2] ?? '');
      }
    }

    const node = createNode(lower, attrs);
    node.parentElement = parent;
    parent.children.push(node);

    if (selfClosing !== '/' && !VOID_TAGS.has(lower)) {
      stack.push(node);
    }
  }

  return {
    body: root,
    querySelector: (selector: string) => root.querySelector(selector),
    querySelectorAll: (selector: string) => root.querySelectorAll(selector),
  } as unknown as Document;
}

await describe('StatusMatrix primitive', async () => {
  await test('renders 4-match grouped headers, anchor cells, failed vs loss distinction, health badge, and progress bar', () => {
    const section: StatusMatrixSection = {
      id: 'h2h',
      columnGroups: [{ id: 'seed-1', label: 'Seed 1', columnIds: ['s1-light', 's1-dark'] }],
      columns: [
        { id: 's1-light', label: 'Seed 1 · Light', shortLabel: 'Light' },
        { id: 's1-dark', label: 'Seed 1 · Dark', shortLabel: 'Dark' },
      ],
      rows: [
        { id: 'alpha', label: 'Alpha', secondary: '1500 Elo', summary: '1–1–0' },
        { id: 'beta', label: 'Beta', summary: '0–0–0' },
      ],
      summaryHeader: 'W–L–D',
    };

    const cells: readonly StatusMatrixCell[] = [
      {
        id: 'm1',
        sectionId: 'h2h',
        rowId: 'alpha',
        columnId: 's1-light',
        lifecycle: 'complete',
        result: { kind: 'outcome', outcomeId: 'win' },
        href: '/matches/m1',
        detail: '16,441 ticks · Replay available',
      },
      {
        id: 'm2',
        sectionId: 'h2h',
        rowId: 'alpha',
        columnId: 's1-dark',
        lifecycle: 'complete',
        result: { kind: 'outcome', outcomeId: 'loss' },
        href: '/matches/m2',
      },
      {
        id: 'm3',
        sectionId: 'h2h',
        rowId: 'beta',
        columnId: 's1-light',
        lifecycle: 'running',
        progress: { value: 4180, max: 28800 },
        health: 'warning',
        detail: 'Tick 4,180 / 28,800 · 32s elapsed',
      },
      {
        id: 'm4',
        sectionId: 'h2h',
        rowId: 'beta',
        columnId: 's1-dark',
        lifecycle: 'failed',
        href: '/matches/m4',
        detail: 'Exit 137 · Worker OOM',
      },
    ];

    const html = renderToStaticMarkup(
      createElement(StatusMatrix, {
        title: 'Head-to-head matrix',
        locale: 'en-US',
        sections: [section],
        cells,
        outcomes: validOutcomes,
        selected: 'm1',
      }),
    );

    assert.match(html, /data-mechane-chart=""/);
    assert.match(html, /data-mechane-status-matrix=""/);
    assert.match(html, /scope="colgroup"[^>]*colSpan="2"[^>]*>Seed 1<\/th>/i);
    assert.ok(html.includes('>Light</th>'));
    assert.ok(html.includes('>Dark</th>'));
    assert.ok(html.includes('>W–L–D</th>'));

    // Real <a href> rendered for navigable cells
    assert.match(html, /<a[^>]*href="\/matches\/m1"/);
    assert.match(html, /<a[^>]*href="\/matches\/m2"/);
    assert.match(html, /<a[^>]*href="\/matches\/m4"/);

    // Gameplay loss vs execution failure are distinct kinds and glyphs
    assert.match(html, /data-cell-id="m2"[^>]*data-cell-lifecycle="complete"[^>]*data-cell-kind="outcome-negative"/);
    assert.match(html, /data-cell-id="m4"[^>]*data-cell-lifecycle="failed"[^>]*data-cell-kind="failed"/);

    // Active progress track and health marker render cleanly
    assert.match(html, /data-cell-health="warning"/);
    assert.match(html, /data-cell-progress=""/);

    // Selected cell populates the fixed-height readout
    assert.ok(html.includes('Alpha · Seed 1 · Light · Win · 16,441 ticks · Replay available'));

    // Single tab stop across all 4 cells
    const tabZero = [...html.matchAll(/tabindex="0"/gi)];
    const tabNeg = [...html.matchAll(/tabindex="-1"/gi)];
    assert.equal(tabZero.length, 1);
    assert.equal(tabNeg.length, 3);
    assert.doesNotMatch(html, /aria-live=/);
  });

  await test('scales cleanly to 78-match grid (13 opponents x 6 columns) with single tab stop and solo numeric 0.0% distinct from queued', () => {
    const columns = [
      { id: 's1-l', label: 'Seed 1 Light', shortLabel: 'L' },
      { id: 's1-d', label: 'Seed 1 Dark', shortLabel: 'D' },
      { id: 's2-l', label: 'Seed 2 Light', shortLabel: 'L' },
      { id: 's2-d', label: 'Seed 2 Dark', shortLabel: 'D' },
      { id: 's3-l', label: 'Seed 3 Light', shortLabel: 'L' },
      { id: 's3-d', label: 'Seed 3 Dark', shortLabel: 'D' },
    ];
    const rows = Array.from({ length: 13 }, (_, index) => ({
      id: `opp-${index + 1}`,
      label: `Opponent ${index + 1}`,
      summary: '3–2–1',
    }));
    const cells: StatusMatrixCell[] = [];

    for (const row of rows) {
      for (const column of columns) {
        cells.push({
          id: `${row.id}-${column.id}`,
          sectionId: 'div',
          rowId: row.id,
          columnId: column.id,
          lifecycle: 'complete',
          result: { kind: 'outcome', outcomeId: 'win' },
          href: `/matches/${row.id}-${column.id}`,
        });
      }
    }

    const html78 = renderToStaticMarkup(
      createElement(StatusMatrix, {
        title: 'Division tournament',
        locale: 'en-US',
        sections: [
          {
            id: 'div',
            columnGroups: [
              { id: 's1', label: 'Seed 1', columnIds: ['s1-l', 's1-d'] },
              { id: 's2', label: 'Seed 2', columnIds: ['s2-l', 's2-d'] },
              { id: 's3', label: 'Seed 3', columnIds: ['s3-l', 's3-d'] },
            ],
            columns,
            rows,
            summaryHeader: 'W–L–D',
          },
        ],
        cells,
        outcomes: validOutcomes,
      }),
    );

    assert.equal([...html78.matchAll(/role="gridcell"/g)].length, 78);
    assert.equal([...html78.matchAll(/tabindex="0"/gi)].length, 1);
    assert.equal([...html78.matchAll(/tabindex="-1"/gi)].length, 77);

    // Solo numeric section: 0.0% completed is distinct from queued
    const numericHtml = renderToStaticMarkup(
      createElement(StatusMatrix, {
        title: 'Solo benchmarks',
        locale: 'en-US',
        sections: [
          {
            id: 'solo',
            columns: [
              { id: 's1', label: 'Seed 1' },
              { id: 's2', label: 'Seed 2' },
              { id: 's3', label: 'Seed 3' },
            ],
            rows: [{ id: 'maze', label: 'Maze' }],
            valueFormat: { style: 'percent', maximumFractionDigits: 1 },
            domain: [0, 1],
          },
        ],
        cells: [
          { id: 'n1', rowId: 'maze', columnId: 's1', lifecycle: 'complete', result: { kind: 'numeric', value: 0 } },
          { id: 'n2', rowId: 'maze', columnId: 's2', lifecycle: 'complete', result: { kind: 'numeric', value: 0.765 } },
          { id: 'n3', rowId: 'maze', columnId: 's3', lifecycle: 'queued' },
        ],
      }),
    );

    assert.match(numericHtml, /data-cell-id="n1"[^>]*data-cell-lifecycle="complete"[^>]*data-cell-kind="numeric"/);
    assert.match(numericHtml, /data-cell-id="n3"[^>]*data-cell-lifecycle="queued"[^>]*data-cell-kind="queued"/);
    assert.ok(numericHtml.includes('0%'));
    assert.ok(numericHtml.includes('76.5%'));
  });

  await test('resolves roving keyboard arrow navigation across rows, columns, Home/End, and multiple sections', () => {
    const shapes = [
      { rowCount: 2, columnCount: 4 },
      { rowCount: 2, columnCount: 2 },
    ];

    assert.deepEqual(
      resolveStatusMatrixNavigation(shapes, { sectionIndex: 0, rowIndex: 0, columnIndex: 0 }, 'ArrowRight'),
      { sectionIndex: 0, rowIndex: 0, columnIndex: 1 },
    );
    assert.deepEqual(
      resolveStatusMatrixNavigation(shapes, { sectionIndex: 0, rowIndex: 0, columnIndex: 0 }, 'ArrowLeft'),
      { sectionIndex: 0, rowIndex: 0, columnIndex: 0 },
    );
    // Crossing down into a narrower second section clamps columnIndex to section 1 width
    assert.deepEqual(
      resolveStatusMatrixNavigation(shapes, { sectionIndex: 0, rowIndex: 1, columnIndex: 3 }, 'ArrowDown'),
      { sectionIndex: 1, rowIndex: 0, columnIndex: 1 },
    );
    assert.deepEqual(
      resolveStatusMatrixNavigation(shapes, { sectionIndex: 1, rowIndex: 0, columnIndex: 1 }, 'ArrowUp'),
      { sectionIndex: 0, rowIndex: 1, columnIndex: 1 },
    );
    assert.deepEqual(resolveStatusMatrixNavigation(shapes, { sectionIndex: 0, rowIndex: 1, columnIndex: 2 }, 'Home'), {
      sectionIndex: 0,
      rowIndex: 1,
      columnIndex: 0,
    });
    assert.deepEqual(resolveStatusMatrixNavigation(shapes, { sectionIndex: 0, rowIndex: 1, columnIndex: 2 }, 'End'), {
      sectionIndex: 0,
      rowIndex: 1,
      columnIndex: 3,
    });
    assert.deepEqual(
      resolveStatusMatrixNavigation(shapes, { sectionIndex: 0, rowIndex: 0, columnIndex: 0 }, 'End', true),
      { sectionIndex: 1, rowIndex: 1, columnIndex: 1 },
    );
  });

  await test('passes verifyMechaneDocument inside bleed="inset" and enforces reduced-motion, token-only styling, and SPA click guard', () => {
    const chartHtml = renderToStaticMarkup(
      createElement(StatusMatrix, {
        title: 'Verification matrix',
        locale: 'en-US',
        sections: [{ id: 's', columns: [{ id: 'c1', label: 'Seed 1' }], rows: [{ id: 'r1', label: 'Policy A' }] }],
        cells: [
          {
            id: 'c1',
            sectionId: 's',
            rowId: 'r1',
            columnId: 'c1',
            lifecycle: 'complete',
            result: { kind: 'outcome', outcomeId: 'win' },
            href: '/matches/c1',
          },
        ],
        outcomes: validOutcomes,
      }),
    );

    const doc = buildMockDocumentFromHtml(
      `<main data-mechane-page="workspace"><div data-mechane-bleed="inset">${chartHtml}</div></main>`,
    );
    const report = verifyMechaneDocument(doc);
    assert.deepEqual(report.violations, []);

    const source = readFileSync(resolve(REPO_ROOT, 'packages/charts/src/matrix/status-matrix.tsx'), 'utf8');
    assert.match(source, /isCurrentPageClick/);
    assert.match(source, /\[conditions\.reducedMotion\]: 'none'/);
    assert.match(source, /fontVariantNumeric: 'tabular-nums'/);
    assert.doesNotMatch(source, /fallback/i);
    assert.doesNotMatch(source, /#[0-9a-f]{3,8}/i);
    assert.doesNotMatch(source, /\/unsafe/);
  });

  await test('enforces accessible grid name, row summary aria-describedby, duplicate ID safety, retrying glyph, progress %, and TabSoleSurfaceContext', () => {
    const html = renderToStaticMarkup(
      createElement(
        ChartHeaderOwnerContext.Provider,
        { value: { kind: 'host', surfaceId: 'tab-surface', headingId: 'tab-matrix' } },
        createElement(StatusMatrix, {
          title: 'Live tournament matrix',
          locale: 'en-US',
          sections: [
            {
              id: 's1',
              columns: [
                { id: 'c1', label: 'Seed 1' },
                { id: 'c1', label: 'Seed 1 duplicate' },
                { id: 'c2', label: 'Seed 2' },
              ],
              rows: [
                { id: 'r1', label: 'Alpha', summary: '3–1–0' },
                { id: 'r1', label: 'Alpha duplicate', summary: '0–0–0' },
              ],
              summaryHeader: 'W–L–D',
            },
            {
              id: 's1',
              label: 'Duplicate section',
              columns: [{ id: 'c1', label: 'Seed 1' }],
              rows: [{ id: 'r1', label: 'Ignored' }],
            },
          ],
          cells: [
            {
              id: 'cell-run',
              sectionId: 's1',
              rowId: 'r1',
              columnId: 'c1',
              lifecycle: 'running',
              progress: { value: 1, max: 4 },
            },
            {
              id: 'cell-retry',
              sectionId: 's1',
              rowId: 'r1',
              columnId: 'c2',
              lifecycle: 'retrying',
              progress: { value: 3, max: 4 },
            },
          ],
          outcomes: validOutcomes,
          selected: 'cell-run',
        }),
      ),
    );

    // TabSoleSurfaceContext automatically hides visible title while keeping it as sr-only heading
    assert.match(html, /data-mechane-sr-only=""/);

    // Duplicate section/row/column IDs are deduplicated so exactly 2 cells render with strictly 1 tab stop
    assert.equal([...html.matchAll(/role="gridcell"/g)].length, 2);
    assert.equal([...html.matchAll(/tabindex="0"/gi)].length, 1);
    assert.equal([...html.matchAll(/tabindex="-1"/gi)].length, 1);

    // role="grid" has aria-labelledby pointing to the title heading span
    const gridLabelledBy = /role="grid"[^>]*aria-labelledby="([^"]+)"/.exec(html)?.[1];
    assert.ok(gridLabelledBy !== undefined && html.includes(`id="${gridLabelledBy}"`));

    // Row summary td id is linked via aria-describedby on the row header and cells
    const rowSummaryId = /<th[^>]*scope="row"[^>]*aria-describedby="([^"]+)"/.exec(html)?.[1];
    assert.ok(rowSummaryId !== undefined && html.includes(`id="${rowSummaryId}"`));

    // Progress percentage appears in aria-label and readout; retrying uses distinct ↻ glyph
    assert.ok(html.includes('Running (25%)'));
    assert.ok(html.includes('Retrying (75%)'));
    assert.ok(html.includes('>↻</span>'));
  });
});

loaderHook.deregister();
