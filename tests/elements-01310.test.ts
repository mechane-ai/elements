import { transformSync } from '@swc/core';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { checkElementsPaths } from '../bin/mechane-elements-check.mjs';
import { isSurface, resolveSurfaceRecord } from '../packages/foundations/src/surface-descriptor.ts';
import { formatVerifyReport, verifyMechaneDocument, verifyMechaneRoutes } from '../packages/verify/src/index.ts';

function withTempWorkspace(files: Readonly<Record<string, string>>, run: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'mechane-01310-'));

  try {
    for (const [relativePath, content] of Object.entries(files)) {
      const fullPath = join(dir, relativePath);

      mkdirSync(dirname(fullPath), { recursive: true });
      writeFileSync(fullPath, content, 'utf8');
    }

    run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ============================================================================
// Minimal DOM mock for synchronous verifyMechaneDocument & verifyMechaneRoutes
// ============================================================================

type AttrMap = Readonly<Record<string, string>>;

function toCamelDataKey(attributeName: string): string {
  return attributeName.slice('data-'.length).replaceAll(/-([a-z])/g, (_, char: string) => char.toUpperCase());
}

function matchesSimpleSelector(node: MockNode, selector: string): boolean {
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

    const attrName = attrMatch[1];
    const expectedValue = attrMatch[2];

    if (attrName === undefined) {
      return false;
    }

    const actualValue = node.getAttribute(attrName);

    if (actualValue === null) {
      return false;
    }

    if (expectedValue !== undefined && actualValue !== expectedValue) {
      return false;
    }

    rest = rest.slice(attrMatch[0].length);
  }

  return true;
}

function matchesCompoundSelector(node: MockNode, selector: string): boolean {
  const parts = selector.trim().split(/\s+/);
  const last = parts.at(-1);

  if (last === undefined || !matchesSimpleSelector(node, last)) {
    return false;
  }

  let ancestor = node.parentElement;

  for (let index = parts.length - 2; index >= 0; index -= 1) {
    const part = parts[index];

    if (part === undefined) {
      return false;
    }

    while (ancestor !== null && !matchesSimpleSelector(ancestor, part)) {
      ancestor = ancestor.parentElement;
    }

    if (ancestor === null) {
      return false;
    }

    ancestor = ancestor.parentElement;
  }

  return true;
}

class MockNode {
  readonly tagName: string;
  readonly attributes: Map<string, string>;
  readonly dataset: Record<string, string>;
  readonly children: MockNode[] = [];
  readonly text: string;
  readonly onClickHandler?: (() => void) | undefined;
  parentElement: MockNode | null = null;

  constructor(
    tagName: string,
    attrs: AttrMap = {},
    children: ReadonlyArray<MockNode> = [],
    text = '',
    onClickHandler?: () => void,
  ) {
    this.tagName = tagName.toLowerCase();
    this.attributes = new Map(Object.entries(attrs));
    this.dataset = {};
    this.text = text;
    this.onClickHandler = onClickHandler;
    this.syncDataset();

    for (const child of children) {
      child.parentElement = this;
      this.children.push(child);
    }
  }

  private syncDataset(): void {
    for (const key of Object.keys(this.dataset)) {
      delete this.dataset[key];
    }

    for (const [key, value] of this.attributes) {
      if (key.startsWith('data-')) {
        this.dataset[toCamelDataKey(key)] = value;
      }
    }
  }

  get textContent(): string {
    return [this.text, ...this.children.map((child) => child.textContent)].join('');
  }

  get previousElementSibling(): MockNode | null {
    if (this.parentElement === null) {
      return null;
    }

    const index = this.parentElement.children.indexOf(this);

    return index > 0 ? (this.parentElement.children[index - 1] ?? null) : null;
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
    this.syncDataset();
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
    this.syncDataset();
  }

  click(): void {
    this.onClickHandler?.();
  }

  contains(target: unknown): boolean {
    if (target === this) {
      return true;
    }

    return this.children.some((child) => child.contains(target));
  }

  matches(selectorList: string): boolean {
    return selectorList.split(',').some((selector) => matchesCompoundSelector(this, selector));
  }

  closest(selectorList: string): MockNode | null {
    if (this.matches(selectorList)) {
      return this;
    }

    let current = this.parentElement;

    while (current !== null) {
      if (current.matches(selectorList)) {
        return current;
      }

      current = current.parentElement;
    }

    return null;
  }

  querySelectorAll(selectorList: string): ReadonlyArray<MockNode> {
    const found: MockNode[] = [];
    const visit = (node: MockNode): void => {
      for (const child of node.children) {
        if (child.matches(selectorList)) {
          found.push(child);
        }

        visit(child);
      }
    };

    visit(this);

    return found;
  }

  querySelector(selectorList: string): MockNode | null {
    return this.querySelectorAll(selectorList)[0] ?? null;
  }
}

function el(
  tag: string,
  attrs: AttrMap = {},
  children: ReadonlyArray<MockNode> = [],
  text = '',
  onClick?: () => void,
): MockNode {
  return new MockNode(tag, attrs, children, text, onClick);
}

function asParentNode(node: MockNode): ParentNode {
  return node as unknown as ParentNode;
}

function asHtmlElement(node: MockNode): HTMLElement {
  return node as unknown as HTMLElement;
}

// ============================================================================
// 1. AST Checker 0.131.0 Guarantees
// ============================================================================

await describe('0.131.0 mechane-elements-check root-cause rules', async () => {
  await test('mechane/no-consumer-stylesheet rejects authored CSS files and local CSS imports while allowing approved entrypoints', () => {
    withTempWorkspace(
      {
        'src/foo.css': '.card { color: red; padding: 12px; }\n',
        'src/styles.css': "@layer reset, base;\n@import '@mechane-ai/elements/styles.css';\n",
        'src/good-entry.tsx': "import '@mechane-ai/elements/styles.css';\nexport const ok = true;\n",
        'src/bad-import.tsx': "import './run-pipeline.css';\nexport const bad = true;\n",
      },
      (dir) => {
        const report = checkElementsPaths(['src'], { cwd: dir });
        const stylesheetErrors = report.errors.filter((error) => error.rule === 'mechane/no-consumer-stylesheet');

        assert.equal(stylesheetErrors.length, 2, JSON.stringify(report.errors, null, 2));
        assert.ok(stylesheetErrors.some((error) => error.file === 'src/foo.css'));
        assert.ok(stylesheetErrors.some((error) => error.file === 'src/bad-import.tsx'));
        assert.ok(!stylesheetErrors.some((error) => error.file === 'src/styles.css'));
        assert.ok(!stylesheetErrors.some((error) => error.file === 'src/good-entry.tsx'));
      },
    );
  });

  await test('mechane/no-consumer-style-authoring rejects @stylexjs/stylex, styled-components, and tailwindcss', () => {
    withTempWorkspace(
      {
        'src/stylex-consumer.tsx': "import * as stylex from '@stylexjs/stylex';\nexport const s = stylex;\n",
        'src/styled-consumer.tsx': "import styled from 'styled-components';\nexport const s = styled;\n",
        'src/tw-consumer.tsx': "import tw from 'tailwindcss';\nexport const s = tw;\n",
      },
      (dir) => {
        const report = checkElementsPaths(['src'], { cwd: dir });
        const authoringErrors = report.errors.filter((error) => error.rule === 'mechane/no-consumer-style-authoring');

        assert.equal(authoringErrors.length, 3, JSON.stringify(report.errors, null, 2));
        assert.ok(authoringErrors.some((error) => error.file === 'src/stylex-consumer.tsx'));
        assert.ok(authoringErrors.some((error) => error.file === 'src/styled-consumer.tsx'));
        assert.ok(authoringErrors.some((error) => error.file === 'src/tw-consumer.tsx'));
      },
    );
  });

  await test('mechane/no-style-override rejects className/xstyle/css and mechane/no-inline-style rejects CSS variable bypasses', () => {
    withTempWorkspace(
      {
        'src/overrides.tsx': `
          export function BadOverrides() {
            return (
              <div className="custom-wrapper">
                <section xstyle={{ padding: 4 }} css={{ color: 'red' }}>
                  <span style={{ '--custom': '1px' }}>Hello</span>
                </section>
              </div>
            );
          }
        `,
      },
      (dir) => {
        const report = checkElementsPaths(['src/overrides.tsx'], { cwd: dir });
        const styleOverrides = report.errors.filter((error) => error.rule === 'mechane/no-style-override');
        const inlineStyles = report.errors.filter((error) => error.rule === 'mechane/no-inline-style');

        assert.equal(styleOverrides.length, 3, JSON.stringify(report.errors, null, 2));
        assert.equal(inlineStyles.length, 1, JSON.stringify(report.errors, null, 2));
      },
    );
  });

  await test('mechane/no-style-injection rejects <style>, createElement("style"), and imperative el.style.* mutations', () => {
    withTempWorkspace(
      {
        'src/inject.tsx': `
          export function BadInjection({ el }: { el: HTMLElement }) {
            const node = document.createElement('style');
            el.style.width = '10px';
            return (
              <div>
                <style>{'.x { color: red; }'}</style>
                <span>{node.tagName}</span>
              </div>
            );
          }
        `,
      },
      (dir) => {
        const report = checkElementsPaths(['src/inject.tsx'], { cwd: dir });
        const injectionErrors = report.errors.filter((error) => error.rule === 'mechane/no-style-injection');

        assert.equal(injectionErrors.length, 3, JSON.stringify(report.errors, null, 2));
      },
    );
  });

  await test('mechane/no-reserved-markers rejects data-mechane-* while allowing ordinary data-testid and data-job-id', () => {
    withTempWorkspace(
      {
        'src/markers.tsx': `
          export function Markers() {
            return (
              <div data-testid="runs-root" data-job-id="job-42">
                <span data-mechane-page="workspace">Forged</span>
              </div>
            );
          }
        `,
      },
      (dir) => {
        const report = checkElementsPaths(['src/markers.tsx'], { cwd: dir });
        const markerErrors = report.errors.filter((error) => error.rule === 'mechane/no-reserved-markers');

        assert.equal(markerErrors.length, 1, JSON.stringify(report.errors, null, 2));
        assert.match(markerErrors[0]?.message ?? '', /data-mechane-page/);
      },
    );
  });

  await test('mechane/closed-page-body rejects RecordPage.View, StagePipeline, hideTitle, SidebarSwitcher eyebrow, legacy AppShell/page props, and raw cell columns', () => {
    withTempWorkspace(
      {
        'src/legacy-pages.tsx': `
          import { CollectionPage } from '@mechane-ai/elements/collections';
          import { AppShell, RecordPage, SidebarSwitcher, StagePipeline, WorkspacePage } from '@mechane-ai/elements/layout';
          import { CurveChart } from '@mechane-ai/elements/charts/trend';

          export function LegacyViews() {
            return (
              <AppShell rail={<div />} sidebar={<div />}>
                <SidebarSwitcher label="Switch" eyebrow="Arena" title="Alpha" value="a" options={[]} onSelect={() => {}} />
                <RecordPage.View title="Run" />
                <StagePipeline stages={[]} />
                <CurveChart title="Loss" hideTitle />
                <WorkspacePage title="Analysis" content={<div />} bleed="inset" placeholder={<div />} />
                <CollectionPage
                  title="Runs"
                  items={[]}
                  columns={[{ id: 'name', label: 'Name', cell: (row: { name: string }) => row.name }]}
                />
              </AppShell>
            );
          }
        `,
      },
      (dir) => {
        const report = checkElementsPaths(['src/legacy-pages.tsx'], { cwd: dir });
        const closedErrors = report.errors.filter((error) => error.rule === 'mechane/closed-page-body');
        const messages = closedErrors.map((error) => error.message).join('\n');

        assert.match(messages, /AppShell\.rail/);
        assert.match(messages, /AppShell\.sidebar/);
        assert.match(messages, /SidebarSwitcher\.eyebrow/);
        assert.match(messages, /RecordPage\.View/);
        assert.match(messages, /StagePipeline/);
        assert.match(messages, /hideTitle/);
        assert.match(messages, /legacy "content"/);
        assert.match(messages, /legacy "bleed"/);
        assert.match(messages, /legacy "placeholder"/);
        assert.match(messages, /legacy "items"/);
        assert.match(messages, /raw table column objects/i);
      },
    );
  });

  await test('mechane/no-compound-nav-label rejects "Division & Tracks" in tabs while allowing "Activity log" and "R&D"', () => {
    withTempWorkspace(
      {
        'src/tabs.tsx': `
          import { WorkspacePage } from '@mechane-ai/elements/layout';

          export function TabLabels() {
            return (
              <WorkspacePage
                title="Overview"
                body={{
                  kind: 'tabs',
                  label: 'Sections',
                  tabs: [
                    { id: 'div', label: 'Division & Tracks', body: { kind: 'single', surface: null as never } },
                    { id: 'activity', label: 'Activity log', body: { kind: 'single', surface: null as never } },
                    { id: 'rd', label: 'R&D', body: { kind: 'single', surface: null as never } },
                  ],
                }}
              />
            );
          }
        `,
      },
      (dir) => {
        const report = checkElementsPaths(['src/tabs.tsx'], { cwd: dir });
        const compoundErrors = report.errors.filter((error) => error.rule === 'mechane/no-compound-nav-label');

        assert.equal(compoundErrors.length, 1, JSON.stringify(report.errors, null, 2));
        assert.match(compoundErrors[0]?.message ?? '', /Division & Tracks/);
      },
    );
  });
});

// ============================================================================
// 2. Runtime Surfaces, Reads, Row Actions, and BarMeter
// ============================================================================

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

await describe('0.131.0 runtime surfaces, readAfter, nullable rowAction, and BarMeter', async () => {
  await test('resolveSurfaceRecord throws on forged descriptors and official factories register opaque descriptors with placeholders', async () => {
    assert.throws(() => resolveSurfaceRecord({} as never), TypeError);
    assert.throws(() => resolveSurfaceRecord(null as never), TypeError);

    const { collectionSurface, detailsSurface } = await import('../packages/collections/src/surfaces.tsx');
    const { detailItems } = await import('../packages/collections/src/detail-items.ts');
    const { matrixSurface } = await import('../packages/charts/src/figure/chart-surface.tsx');
    const { readingSurface } = await import('../packages/layout/src/surfaces.tsx');
    const { workbenchSurface } = await import('../packages/layout/src/workbench.tsx');
    const { viewportSurface } = await import('../packages/content/src/surfaces.tsx');

    type Row = { readonly id: string; readonly name: string };

    const col = collectionSurface<Row>({
      title: 'Runs',
      data: [{ id: '1', name: 'Baseline' }],
      columns: [],
      getRowId: (row) => row.id,
      rowAction: { href: (row) => `/runs/${row.id}` },
    });
    const det = detailsSurface({ fields: [detailItems.text('Model', 'v1')] });
    const mat = matrixSurface({
      title: 'Win rate',
      data: { rows: [{ id: 'a', label: 'A' }], columns: [{ id: 'b', label: 'B' }], cells: [] },
      palette: 'sequential',
      domain: [0, 1],
      valueLabel: 'Win rate',
      valueFormat: { style: 'percent' },
    });
    const read = readingSurface({ title: 'Notes', sections: [{ body: 'Details here.' }] });
    const vp = viewportSurface({ label: 'Canvas', render: () => createElement('canvas') });
    const wb = workbenchSurface({ surface: vp });

    const cases = [
      { surface: col, kind: 'collection', bleed: 'full' },
      { surface: det, kind: 'detail', bleed: 'inset' },
      { surface: mat, kind: 'chart', bleed: 'inset' },
      { surface: read, kind: 'reading', bleed: 'reading' },
      { surface: vp, kind: 'viewport', bleed: 'full' },
      { surface: wb, kind: 'workbench', bleed: 'full' },
    ] as const;

    const host = { surfaceId: 'test-surface', owner: 'page' as const, isTabSoleSurface: false };

    for (const item of cases) {
      assert.equal(isSurface(item.surface), true, `Expected ${item.kind} surface to be registered`);
      assert.equal(Object.isFrozen(item.surface), true, `Expected ${item.kind} surface token to be frozen`);
      assert.deepEqual(Object.keys(item.surface), [], `Expected ${item.kind} surface token to be opaque`);

      const record = resolveSurfaceRecord(item.surface);

      assert.equal(record.kind, item.kind);
      assert.equal(record.bleed, item.bleed);
      assert.equal(typeof record.renderPlaceholder, 'function');

      const placeholderHtml = renderToStaticMarkup(createElement(() => record.renderPlaceholder(host)));

      assert.ok(placeholderHtml.length > 0, `Expected non-empty placeholder markup for ${item.kind}`);
    }
  });

  await test('readAfter stays pending until parent is ready and propagates failures cleanly', async () => {
    const { readAfter } = await import('../packages/feedback/src/read-view.tsx');

    let selectorCalled = false;
    const pendingParent = readAfter<{ readonly id: string }, string>(
      { status: 'pending', resourceKey: 'run:1' },
      () => {
        selectorCalled = true;

        return { status: 'ready', data: 'should-not-run' };
      },
    );

    assert.equal(selectorCalled, false);
    assert.deepEqual(pendingParent, { status: 'pending', resourceKey: 'run:1' });

    let parentRetried = false;
    const failedParent = readAfter<{ readonly id: string }, string>(
      {
        status: 'failed',
        message: 'Parent failed',
        kind: 'retryable',
        resourceKey: 'run:1',
        onRetry: () => {
          parentRetried = true;
        },
      },
      () => {
        selectorCalled = true;

        return { status: 'ready', data: 'never' };
      },
    );

    assert.equal(selectorCalled, false);
    assert.equal(failedParent.status, 'failed');
    assert.equal(failedParent.message, 'Parent failed');
    assert.equal(failedParent.resourceKey, 'run:1');
    failedParent.onRetry?.();
    assert.equal(parentRetried, true);

    const readyChild = readAfter<{ readonly id: string }, string>(
      { status: 'ready', data: { id: 'run-42' }, resourceKey: 'run:42' },
      (parent) => ({ status: 'ready', data: `metrics:${parent.id}`, resourceKey: 'metrics' }),
    );

    assert.deepEqual(readyChild, { status: 'ready', data: 'metrics:run-42', resourceKey: 'run:42::metrics' });

    const forbiddenParentRetained = readAfter<{ readonly id: string }, string>(
      { status: 'failed', kind: 'forbidden', message: 'Forbidden', data: { id: 'run-42' } },
      () => ({ status: 'ready', data: 'sensitive-child' }),
    );

    assert.equal(forbiddenParentRetained.status, 'failed');
    assert.equal(forbiddenParentRetained.kind, 'forbidden');
    assert.equal(forbiddenParentRetained.data, undefined, 'Forbidden parent must drop child data');
  });

  await test('isRowActionAvailable handles nullable href: (row) => string | null', async () => {
    const { isRowActionAvailable } = await import('../packages/collections/src/data-table-trigger.tsx');

    type JobRow = { readonly id: string; readonly hasDetail: boolean };

    const action = {
      href: (row: JobRow) => (row.hasDetail ? `/jobs/${row.id}` : null),
      label: (row: JobRow) => `Open ${row.id}`,
    };

    assert.equal(isRowActionAvailable(action, { id: 'job-1', hasDetail: true }), true);
    assert.equal(isRowActionAvailable(action, { id: 'job-2', hasDetail: false }), false);

    const navAction = {
      kind: 'navigation' as const,
      href: (row: JobRow) => (row.hasDetail ? `/jobs/${row.id}` : null),
      label: (row: JobRow) => `Open ${row.id}`,
    };

    assert.equal(isRowActionAvailable(navAction, { id: 'job-1', hasDetail: true }), true);
    assert.equal(isRowActionAvailable(navAction, { id: 'job-2', hasDetail: false }), false);
  });

  await test('BarMeter validates zero-inclusion and out-of-domain bounds without silent clamping', async () => {
    const { BarMeter } = await import('../packages/core/src/bar-meter.tsx');

    // Valid domains including zero
    const positiveHtml = renderToStaticMarkup(
      createElement(BarMeter, { value: 0.5, domain: [0, 1], formattedValue: '50%' }),
    );
    const divergingHtml = renderToStaticMarkup(
      createElement(BarMeter, { value: -0.25, domain: [-1, 1], formattedValue: '-0.25', tone: 'negative' }),
    );
    const missingHtml = renderToStaticMarkup(
      createElement(BarMeter, { value: null, domain: [0, 1], formattedValue: '—' }),
    );

    assert.match(positiveHtml, /data-mechane-bar-meter="value"/);
    assert.match(divergingHtml, /data-mechane-bar-meter="value"/);
    assert.match(missingHtml, /data-mechane-bar-meter="missing"/);

    // Domain excluding zero throws RangeError
    assert.throws(
      () => renderToStaticMarkup(createElement(BarMeter, { value: 0.5, domain: [0.2, 1], formattedValue: '50%' })),
      RangeError,
    );
    assert.throws(
      () => renderToStaticMarkup(createElement(BarMeter, { value: -0.5, domain: [-1, -0.2], formattedValue: '-50%' })),
      RangeError,
    );

    // Out-of-domain value throws RangeError (never silently clamps)
    assert.throws(
      () => renderToStaticMarkup(createElement(BarMeter, { value: 1.2, domain: [0, 1], formattedValue: '120%' })),
      RangeError,
    );
    assert.throws(
      () => renderToStaticMarkup(createElement(BarMeter, { value: -0.1, domain: [0, 1], formattedValue: '-10%' })),
      RangeError,
    );
  });
});

loaderHook.deregister();

// ============================================================================
// 3. DOM Verifier 0.131.0 Guarantees (verifyMechaneDocument & verifyMechaneRoutes)
// ============================================================================

await describe('0.131.0 DOM verifier structural & navigation guarantees', async () => {
  await test('verifyMechaneDocument passes with zero false positives on compliant 0.131.0 markup', () => {
    const compliantDoc = el('div', {}, [
      el('div', { 'data-mechane-shell': '', 'data-mechane-active-area': 'analysis' }, [
        el('nav', { 'data-mechane-rail': '' }, [
          el('a', { href: '/runs' }, [], 'Runs'),
          el('a', { 'href': '/analysis', 'aria-current': 'location' }, [], 'Analysis'),
        ]),
        el('div', { 'data-mechane-sidebar-area': 'analysis' }, [el('a', { href: '/analysis' }, [], 'Overview')]),
        el('main', { 'data-mechane-page': 'workspace', 'data-page-viewport': '' }, [
          el('header', { 'data-mechane-toolbar': '' }, [
            el('h1', {}, [], 'Analysis'),
            el(
              'a',
              { 'href': '/docs', 'data-mechane-page-action': '', 'data-mechane-action-appearance': 'button' },
              [],
              'Open guide',
            ),
          ]),
          el('div', { 'data-mechane-identity-band': '' }, [
            el('dl', { 'data-mechane-fact-list': '' }, [el('dt', {}, [], 'Suite'), el('dd', {}, [], 'Alpha')]),
          ]),
          el('div', { 'data-mechane-block': 'summary' }, [el('div', { 'data-mechane-metric': '' }, [], '98.2%')]),
          el(
            'div',
            {
              'data-mechane-block': 'surface',
              'data-mechane-surface-owner': 'page',
              'data-mechane-surface-kind': 'chart',
            },
            [el('figure', { 'data-mechane-chart': '' }, [el('figcaption', {}, [], 'Training loss')])],
          ),
        ]),
      ]),
    ]);

    const report = verifyMechaneDocument(asParentNode(compliantDoc));

    assert.equal(report.isPassed, true, formatVerifyReport(report));
  });

  await test('verifyMechaneDocument catches all seven 0.131.0 ownership, summary, chart, rail, and toolbar violations', () => {
    // 1. unowned-page-content (AppShell renders <main> wrapping <div data-mechane-page="workspace">)
    const unownedDoc = el('div', {}, [
      el('main', {}, [
        el('div', { 'data-mechane-page': 'workspace' }, [
          el('div', { 'data-mechane-block': 'surface', 'data-mechane-surface-owner': 'page' }, [], 'Owned'),
          el('div', {}, [], 'Ad-hoc unowned paragraph directly inside page'),
        ]),
      ]),
    ]);
    const unownedCodes = new Set(verifyMechaneDocument(asParentNode(unownedDoc)).violations.map((v) => v.code));

    assert.equal(unownedCodes.has('unowned-page-content'), true);

    // 2. surface-owner-mismatch
    const badOwnerDoc = el('div', {}, [
      el('main', { 'data-mechane-page': 'workspace' }, [
        el('div', { 'data-mechane-block': 'surface', 'data-mechane-surface-owner': 'rogue-host' }, [], 'Bad owner'),
      ]),
    ]);
    const badOwnerCodes = new Set(verifyMechaneDocument(asParentNode(badOwnerDoc)).violations.map((v) => v.code));

    assert.equal(badOwnerCodes.has('surface-owner-mismatch'), true);

    // 3. unexpected-nested-surface (e.g. collection nested inside chart)
    const nestedSurfaceDoc = el('div', {}, [
      el('main', { 'data-mechane-page': 'workspace' }, [
        el(
          'div',
          {
            'data-mechane-block': 'surface',
            'data-mechane-surface-owner': 'page',
            'data-mechane-surface-kind': 'chart',
          },
          [el('div', { 'data-mechane-surface-kind': 'collection' }, [], 'Nested table')],
        ),
      ]),
    ]);
    const nestedCodes = new Set(verifyMechaneDocument(asParentNode(nestedSurfaceDoc)).violations.map((v) => v.code));

    assert.equal(nestedCodes.has('unexpected-nested-surface'), true);

    // 4. chart-header-owner-missing (both standalone without figcaption and host-owned outside tabpanel)
    const missingChartTitleDoc = el('div', {}, [
      el('main', { 'data-mechane-page': 'workspace' }, [
        el('figure', { 'data-mechane-chart': '' }, [el('svg', {}, [])]),
        el('figure', { 'data-mechane-chart': '', 'data-mechane-chart-header-owner': 'host' }, [el('svg', {}, [])]),
      ]),
    ]);
    const chartHeaderViolations = verifyMechaneDocument(asParentNode(missingChartTitleDoc)).violations.filter(
      (v) => v.code === 'chart-header-owner-missing',
    );

    assert.equal(chartHeaderViolations.length, 2);

    // 5. invalid-summary-content (summary block with lone badge instead of metric/fact-list)
    const invalidSummaryDoc = el('div', {}, [
      el('main', { 'data-mechane-page': 'workspace' }, [
        el('div', { 'data-mechane-block': 'summary' }, [el('span', {}, [], 'Warning badge')]),
      ]),
    ]);
    const summaryCodes = new Set(verifyMechaneDocument(asParentNode(invalidSummaryDoc)).violations.map((v) => v.code));

    assert.equal(summaryCodes.has('invalid-summary-content'), true);

    // 6. rail-sidebar-area-mismatch
    const mismatchShellDoc = el('div', {}, [
      el('div', { 'data-mechane-shell': '', 'data-mechane-active-area': 'runs' }, [
        el('div', { 'data-mechane-sidebar-area': 'analysis' }, [el('a', { href: '/analysis' }, [], 'Analysis')]),
      ]),
    ]);
    const areaCodes = new Set(verifyMechaneDocument(asParentNode(mismatchShellDoc)).violations.map((v) => v.code));

    assert.equal(areaCodes.has('rail-sidebar-area-mismatch'), true);

    // 7. toolbar-action-appearance (nav action link in toolbar missing data-mechane-action-appearance="button")
    const badToolbarActionDoc = el('div', {}, [
      el('main', { 'data-mechane-page': 'workspace' }, [
        el('header', { 'data-mechane-toolbar': '' }, [
          el('h1', {}, [], 'Runs'),
          el('a', { 'href': '/docs', 'data-mechane-page-action': '' }, [], 'Docs'),
        ]),
      ]),
    ]);
    const toolbarCodes = new Set(
      verifyMechaneDocument(asParentNode(badToolbarActionDoc)).violations.map((v) => v.code),
    );

    assert.equal(toolbarCodes.has('toolbar-action-appearance'), true);
  });

  await test('verifyMechaneRoutes flags an inert NavigationRail whose click fails to update [data-mechane-active-area]', async () => {
    const inertReport = await verifyMechaneRoutes({
      routes: [{ path: '/runs' }],
      renderRoute: async () => ({
        container: asHtmlElement(
          el('div', {}, [
            el('div', { 'data-mechane-shell': '', 'data-mechane-active-area': 'runs' }, [
              el('nav', { 'data-mechane-rail': '' }, [
                el('a', { 'href': '/runs', 'aria-current': 'location' }, [], 'Runs'),
                el('a', { href: '/analysis' }, [], 'Analysis'),
              ]),
              el('div', { 'data-mechane-sidebar-area': 'runs' }, [el('a', { href: '/runs' }, [], 'All runs')]),
              el('main', { 'data-mechane-page': 'collection' }, [el('p', {}, [], 'Runs table')]),
            ]),
          ]),
        ),
        unmount: () => undefined,
      }),
    });

    assert.equal(inertReport.isPassed, false);
    assert.ok(
      inertReport.results[0]?.report.violations.some((v) => v.code === 'rail-sidebar-area-mismatch'),
      `Expected rail-sidebar-area-mismatch for inert NavigationRail, got: ${JSON.stringify(inertReport.results[0]?.report.violations)}`,
    );

    // Working NavigationRail that updates active area and sidebar area passes cleanly
    const workingReport = await verifyMechaneRoutes({
      routes: [{ path: '/runs' }],
      renderRoute: async () => {
        const sidebar = el('div', { 'data-mechane-sidebar-area': 'runs' }, [
          el('a', { href: '/runs' }, [], 'All runs'),
        ]);
        const runsLink = el('a', { 'href': '/runs', 'aria-current': 'location' }, [], 'Runs');
        const shell = el('div', { 'data-mechane-shell': '', 'data-mechane-active-area': 'runs' }, [
          el('nav', { 'data-mechane-rail': '' }, [
            runsLink,
            el('a', { href: '/analysis' }, [], 'Analysis', () => {
              shell.setAttribute('data-mechane-active-area', 'analysis');
              sidebar.setAttribute('data-mechane-sidebar-area', 'analysis');
              runsLink.removeAttribute('aria-current');
            }),
          ]),
          sidebar,
          el('main', { 'data-mechane-page': 'collection' }, [el('p', {}, [], 'Runs table')]),
        ]);

        return { container: asHtmlElement(el('div', {}, [shell])), unmount: () => undefined };
      },
    });

    assert.equal(workingReport.isPassed, true, JSON.stringify(workingReport.results[0]?.report.violations));
  });
});
