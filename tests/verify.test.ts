import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  assertMechaneRoutes,
  assertNoNavigationFlash,
  formatVerifyReport,
  formatVerifyRoutesReport,
  verifyMechaneDocument,
  verifyMechanePage,
  verifyMechaneRoutes,
  verifyNavigationNoFlash,
} from '../packages/verify/src/index.ts';
import type { VerifyPageLike } from '../packages/verify/src/index.ts';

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
  readonly attributes: ReadonlyMap<string, string>;
  readonly dataset: Readonly<Record<string, string>>;
  readonly children: MockNode[] = [];
  readonly text: string;
  parentElement: MockNode | null = null;

  constructor(tagName: string, attrs: AttrMap = {}, children: ReadonlyArray<MockNode> = [], text = '') {
    this.tagName = tagName.toLowerCase();
    this.attributes = new Map(Object.entries(attrs));

    const dataEntries: Array<readonly [string, string]> = [];

    for (const [key, value] of this.attributes) {
      if (key.startsWith('data-')) {
        dataEntries.push([toCamelDataKey(key), value]);
      }
    }

    this.dataset = Object.fromEntries(dataEntries);
    this.text = text;

    for (const child of children) {
      child.parentElement = this;
      this.children.push(child);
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

  contains(other: MockNode): boolean {
    let current: MockNode | null = other;

    while (current !== null) {
      if (current === this) {
        return true;
      }

      current = current.parentElement;
    }

    return false;
  }

  querySelectorAll(selectorList: string): ReadonlyArray<MockNode> {
    const matched: MockNode[] = [];

    const visit = (node: MockNode): void => {
      for (const child of node.children) {
        if (child.matches(selectorList)) {
          matched.push(child);
        }

        visit(child);
      }
    };

    visit(this);

    return matched;
  }

  querySelector(selectorList: string): MockNode | null {
    return this.querySelectorAll(selectorList)[0] ?? null;
  }
}

function el(tag: string, attrs: AttrMap = {}, children: ReadonlyArray<MockNode> = [], text = ''): MockNode {
  return new MockNode(tag, attrs, children, text);
}

function asParentNode(node: MockNode): ParentNode {
  return node as unknown as ParentNode;
}

await describe('@mechane-ai/elements/verify synchronous DOM verifiers', async () => {
  await test('verifyMechaneDocument passes on a compliant tabbed full-bleed collection view', () => {
    const root = el('div', {}, [
      el('main', { 'data-mechane-page': 'workspace', 'data-page-viewport': '' }, [
        el('header', { 'data-mechane-toolbar': '' }, [el('button', { 'data-mechane-page-action': '' }, [], 'New run')]),
        el('div', { 'data-mechane-tab-bar': 'top' }, [
          el('div', { role: 'tablist' }, []),
          el('div', { 'data-mechane-collection-controls': '' }, []),
        ]),
        el('section', { 'data-mechane-bleed': 'full', 'data-mechane-surface': '' }, [
          el('table', { 'data-mechane-table': '' }, [
            el('span', { 'data-mechane-table-secondary': '' }, [], 'llama-3.3-70b'),
          ]),
        ]),
      ]),
    ]);

    const report = verifyMechaneDocument(asParentNode(root));

    assert.equal(report.isPassed, true, formatVerifyReport(report));
    assert.equal(report.violations.length, 0);
    assert.equal(formatVerifyReport(report), '');
  });

  await test('verifyMechaneDocument detects structural violations across grammar rules', () => {
    const root = el('div', {}, [
      el('main', { 'data-mechane-page': 'workspace', 'data-page-viewport': '' }, [
        el('header', { 'data-mechane-toolbar': '' }, [
          el('button', { 'data-mechane-page-action': '' }, [], 'Refresh'),
          el('button', { 'data-mechane-page-action': '' }, [], 'Export'),
          el('button', { 'data-mechane-page-action': '' }, [], 'Share'),
          el('button', { 'data-mechane-page-action': '' }, [], 'Archive'),
        ]),
        el('div', { 'data-mechane-hero': '' }, [], 'Floating hero above tabs'),
        el('div', { 'data-mechane-tab-bar': 'top' }, [el('div', { role: 'tablist' }, [])]),
        el('div', { 'data-mechane-page': 'collection' }, []),
        el('div', { 'data-mechane-panel': '' }, [
          el('div', { 'data-mechane-bleed': 'inset' }, [
            el('table', { 'data-mechane-table': '' }, [
              el(
                'span',
                { 'data-mechane-table-secondary': '' },
                [],
                'Long prose sentence describing the entire job run history in detail.',
              ),
            ]),
          ]),
        ]),
      ]),
    ]);

    const report = verifyMechaneDocument(asParentNode(root));
    const codes = new Set(report.violations.map((violation) => violation.code));

    assert.equal(report.isPassed, false);
    assert.ok(codes.has('refresh-button-in-toolbar'));
    assert.ok(codes.has('too-many-toolbar-actions'));
    assert.ok(codes.has('tab-bar-not-top-level'));
    assert.ok(codes.has('nested-page-archetype'));
    assert.ok(codes.has('panel-wrapping-data-surface'));
    assert.ok(codes.has('table-in-inset-bleed'));
    assert.ok(codes.has('table-secondary-too-long'));
    assert.match(formatVerifyReport(report), /mechane page verification failed/);
  });

  await test('verifyNavigationNoFlash and assertNoNavigationFlash pass when warm and fail on visible loading indicators', () => {
    const warmRoot = el('div', {}, [
      el('main', {}, [
        el('div', { 'aria-hidden': 'true' }, [el('div', { 'data-mechane-placeholder': '' }, [])]),
        el('table', { 'data-mechane-table': '' }, []),
      ]),
    ]);

    const warmReport = verifyNavigationNoFlash(asParentNode(warmRoot));

    assert.equal(warmReport.isPassed, true);
    assert.doesNotThrow(() => {
      assertNoNavigationFlash(asParentNode(warmRoot));
    });

    const flashingRoot = el('div', {}, [
      el('main', {}, [el('div', { 'aria-busy': 'true' }, []), el('div', { 'data-mechane-placeholder': '' }, [])]),
    ]);

    const flashReport = verifyNavigationNoFlash(asParentNode(flashingRoot));

    assert.equal(flashReport.isPassed, false);
    assert.equal(flashReport.violations.length, 2);
    assert.ok(flashReport.violations.every((violation) => violation.code === 'navigation-flash'));
    assert.throws(() => {
      assertNoNavigationFlash(asParentNode(flashingRoot));
    }, /navigation-flash/);
  });

  await test('verifyMechaneDocument detects v0.110 grammar violations with zero false positives on compliant markup', () => {
    const violationsRoot = el('div', {}, [
      el('nav', {}, [el('a', { href: '/runs' }, [], 'eval_runs_list')]),
      el('main', { 'data-mechane-page': 'workspace', 'data-page-viewport': '' }, [
        el('header', { 'data-mechane-toolbar': '' }, [
          el('span', { 'data-mechane-badge': '' }, [], 'Beta'),
          el('span', { 'data-mechane-status': '' }, [], 'raw_status_key'),
        ]),
        el('div', { 'data-mechane-tab-bar': 'top' }, [
          el('div', { role: 'tablist' }, [
            el('button', { 'role': 'tab', 'aria-selected': 'true' }, [], 'Checkpoints (12)'),
          ]),
        ]),
        el('div', { role: 'tabpanel' }, [
          el('h2', {}, [], 'Checkpoints'),
          el('p', {}, [], 'Loading checkpoints…'),
          el('dl', { 'data-mechane-surface': 'metrics' }, [
            el(
              'dd',
              { 'data-mechane-metric-detail': '' },
              [],
              'This metric detail exceeds forty-eight characters cleanly.',
            ),
          ]),
          el('dl', { 'data-mechane-surface': 'metrics' }, []),
          el('div', { 'data-mechane-bleed': 'full' }, [
            el('table', { 'data-mechane-table': '' }, [
              el('thead', {}, [
                el('tr', {}, [
                  el('th', {}, [], 'Model'),
                  el('th', {}, [], 'Score'),
                  el('th', {}, [], 'Pass'),
                  el('th', {}, [], 'Fail'),
                  el('th', {}, [], 'Latency'),
                  el('th', {}, [], 'Cost'),
                  el('th', {}, [], 'Tokens'),
                  el('th', {}, [], 'Updated'),
                ]),
              ]),
            ]),
          ]),
        ]),
      ]),
    ]);

    const report = verifyMechaneDocument(asParentNode(violationsRoot));
    const codes = new Set(report.violations.map((violation) => violation.code));

    assert.equal(report.isPassed, false);
    assert.ok(codes.has('toolbar-badge-soup'), `Expected toolbar-badge-soup in ${JSON.stringify([...codes])}`);
    assert.ok(codes.has('visible-loading-text'), `Expected visible-loading-text in ${JSON.stringify([...codes])}`);
    assert.ok(codes.has('raw-snake-case-label'), `Expected raw-snake-case-label in ${JSON.stringify([...codes])}`);
    assert.ok(codes.has('table-too-many-columns'), `Expected table-too-many-columns in ${JSON.stringify([...codes])}`);
    assert.ok(codes.has('multiple-metric-grids'), `Expected multiple-metric-grids in ${JSON.stringify([...codes])}`);
    assert.ok(codes.has('duplicate-tab-heading'), `Expected duplicate-tab-heading in ${JSON.stringify([...codes])}`);
    assert.ok(codes.has('metric-detail-too-long'), `Expected metric-detail-too-long in ${JSON.stringify([...codes])}`);

    // Clean markup with Freshness in toolbar, sr-only loading text, code identifier, and 7 data cols + Select passes.
    const cleanRoot = el('div', {}, [
      el('nav', {}, [el('a', { href: '/runs' }, [], 'Evaluation runs')]),
      el('main', { 'data-mechane-page': 'workspace', 'data-page-viewport': '' }, [
        el('header', { 'data-mechane-toolbar': '' }, [
          el('span', { 'data-mechane-freshness': 'stale' }, [el('span', { 'data-mechane-status': '' }, [], 'Stale')]),
          el('button', { 'data-mechane-page-action': '' }, [], 'New run'),
        ]),
        el('div', { 'data-mechane-tab-bar': 'top' }, [
          el('div', { role: 'tablist' }, [
            el('button', { 'role': 'tab', 'aria-selected': 'true' }, [], 'Checkpoints (12)'),
          ]),
        ]),
        el('div', { role: 'tabpanel' }, [
          el('span', { 'data-mechane-sr-only': '' }, [], 'Loading checkpoints'),
          el('dl', { 'data-mechane-surface': 'metrics' }, [
            el('dd', { 'data-mechane-metric-detail': '' }, [], 'Median across 12 runs'),
          ]),
          el('div', { 'data-mechane-bleed': 'full' }, [
            el('table', { 'data-mechane-table': '' }, [
              el('caption', { 'data-mechane-sr-only': '' }, [], 'Loading caption ignored'),
              el('thead', {}, [
                el('tr', {}, [
                  el('th', { 'aria-label': 'Select' }, []),
                  el('th', {}, [el('code', {}, [], 'model_id')]),
                  el('th', {}, [], 'Score'),
                  el('th', {}, [], 'Pass'),
                  el('th', {}, [], 'Fail'),
                  el('th', {}, [], 'Latency'),
                  el('th', {}, [], 'Cost'),
                  el('th', {}, [], 'Updated'),
                ]),
              ]),
            ]),
          ]),
        ]),
      ]),
    ]);

    const cleanReport = verifyMechaneDocument(asParentNode(cleanRoot));

    assert.equal(cleanReport.isPassed, true, formatVerifyReport(cleanReport));
  });

  await test('verifyMechanePage detects toolbar-wrapped when toolbar height exceeds 52px', async () => {
    const fakeToolbar = {
      tagName: 'div',
      children: [],
      textContent: 'Runs',
      getAttribute: () => null,
      matches: (selector: string) => selector.includes('data-mechane-toolbar'),
      closest: () => null,
      querySelectorAll: () => [],
      querySelector: () => null,
      getBoundingClientRect: () => ({ width: 800, height: 96, top: 0, bottom: 96, left: 0, right: 800 }),
    };

    const fakePage: VerifyPageLike = {
      evaluate: async (fn, arg) => {
        const previousDoc = globalThis.document;
        const previousWin = globalThis.window;

        const fakeDoc = {
          documentElement: { scrollWidth: 800 },
          querySelectorAll: (selector: string) => (selector === '[data-mechane-toolbar]' ? [fakeToolbar] : []),
          querySelector: () => null,
        };

        const fakeWin = {
          innerWidth: 1024,
          getComputedStyle: () => ({
            display: 'flex',
            visibility: 'visible',
            clipPath: 'none',
            width: '800px',
            height: '96px',
          }),
        };

        Object.defineProperty(globalThis, 'document', { value: fakeDoc, configurable: true });
        Object.defineProperty(globalThis, 'window', { value: fakeWin, configurable: true });

        try {
          return fn(arg);
        } finally {
          Object.defineProperty(globalThis, 'document', { value: previousDoc, configurable: true });
          Object.defineProperty(globalThis, 'window', { value: previousWin, configurable: true });
        }
      },
    };

    const report = await verifyMechanePage(fakePage);

    assert.equal(report.isPassed, false);
    assert.ok(
      report.violations.some((violation) => violation.code === 'toolbar-wrapped'),
      `Expected toolbar-wrapped violation, got: ${JSON.stringify(report.violations)}`,
    );
  });

  await test('verifyMechaneDocument detects duplicate-tab-heading on route-backed PageNavigation tabs', () => {
    const routeTabViolationRoot = el('div', {}, [
      el('main', { 'data-mechane-page': 'workspace', 'data-page-viewport': '' }, [
        el('header', { 'data-mechane-toolbar': '' }, [el('h1', {}, [], 'Overview')]),
        el('div', { 'data-mechane-tab-bar': 'top' }, [
          el('nav', {}, [
            el('a', { 'href': '/overview', 'aria-current': 'page' }, [], 'Overview'),
            el('a', { href: '/runs' }, [], 'Runs'),
          ]),
        ]),
        el('section', { 'data-mechane-block': 'surface', 'data-mechane-bleed': 'inset' }, [
          el('h2', {}, [], 'Overview'),
        ]),
      ]),
    ]);

    const violationReport = verifyMechaneDocument(asParentNode(routeTabViolationRoot));

    assert.equal(violationReport.isPassed, false);
    assert.ok(
      violationReport.violations.some((violation) => violation.code === 'duplicate-tab-heading'),
      `Expected duplicate-tab-heading on route tab, got: ${JSON.stringify(violationReport.violations)}`,
    );

    // Distinct body heading passes even if toolbar <h1> matches the active route tab label.
    const routeTabCleanRoot = el('div', {}, [
      el('main', { 'data-mechane-page': 'workspace', 'data-page-viewport': '' }, [
        el('header', { 'data-mechane-toolbar': '' }, [el('h1', {}, [], 'Overview')]),
        el('div', { 'data-mechane-tab-bar': 'top' }, [
          el('nav', {}, [
            el('a', { 'href': '/overview', 'aria-current': 'page' }, [], 'Overview'),
            el('a', { href: '/runs' }, [], 'Runs'),
          ]),
        ]),
        el('section', { 'data-mechane-block': 'surface', 'data-mechane-bleed': 'inset' }, [
          el('h2', {}, [], 'Latency distribution'),
        ]),
      ]),
    ]);

    const cleanReport = verifyMechaneDocument(asParentNode(routeTabCleanRoot));

    assert.equal(cleanReport.isPassed, true, formatVerifyReport(cleanReport));
  });

  await test('verifyMechanePage skips flush-tab-to-full-bleed-gap after summary block and flags real gap and cell overflow', async () => {
    type Rect = { width: number; height: number; top: number; bottom: number; left: number; right: number };

    class LayoutMockNode extends MockNode {
      readonly rect: Rect;
      readonly scrollHeight: number;
      readonly clientHeight: number;

      constructor(
        tagName: string,
        attrs: AttrMap,
        children: ReadonlyArray<MockNode>,
        text: string,
        rect: Rect,
        scrollHeight = rect.height,
        clientHeight = rect.height,
      ) {
        super(tagName, attrs, children, text);
        this.rect = rect;
        this.scrollHeight = scrollHeight;
        this.clientHeight = clientHeight;
      }

      getBoundingClientRect(): Rect {
        return this.rect;
      }
    }

    const fullRect = (top: number, height: number): Rect => ({
      width: 1000,
      height,
      top,
      bottom: top + height,
      left: 0,
      right: 1000,
    });

    const runWithFakeDom = async (docNode: LayoutMockNode) => {
      const fakePage: VerifyPageLike = {
        evaluate: async (fn, arg) => {
          const previousDoc = globalThis.document;
          const previousWin = globalThis.window;

          const fakeDoc = {
            documentElement: { scrollWidth: 1000 },
            querySelectorAll: (selector: string) => docNode.querySelectorAll(selector),
            querySelector: (selector: string) => docNode.querySelector(selector),
          };

          const fakeWin = {
            innerWidth: 1000,
            getComputedStyle: () => ({
              display: 'block',
              visibility: 'visible',
              clipPath: 'none',
              width: '1000px',
              height: '48px',
            }),
          };

          Object.defineProperty(globalThis, 'document', { value: fakeDoc, configurable: true });
          Object.defineProperty(globalThis, 'window', { value: fakeWin, configurable: true });

          try {
            return fn(arg);
          } finally {
            Object.defineProperty(globalThis, 'document', { value: previousDoc, configurable: true });
            Object.defineProperty(globalThis, 'window', { value: previousWin, configurable: true });
          }
        },
      };

      return verifyMechanePage(fakePage);
    };

    // Case 1: summary block precedes full-bleed surface -> NO flush-tab-to-full-bleed-gap false positive.
    const summaryThenFull = new LayoutMockNode(
      'div',
      {},
      [
        new LayoutMockNode(
          'main',
          { 'data-mechane-page': 'workspace', 'data-page-viewport': '' },
          [
            new LayoutMockNode('div', { 'data-mechane-tab-bar': 'top' }, [], '', fullRect(48, 40)),
            new LayoutMockNode(
              'div',
              { role: 'tabpanel' },
              [
                new LayoutMockNode(
                  'div',
                  { 'data-mechane-block': 'summary', 'data-mechane-bleed': 'inset' },
                  [new LayoutMockNode('div', { 'data-mechane-metric': '' }, [], '12', fullRect(88, 40))],
                  '',
                  fullRect(88, 120),
                ),
                new LayoutMockNode(
                  'div',
                  { 'data-mechane-block': 'surface', 'data-mechane-bleed': 'full' },
                  [],
                  '',
                  fullRect(208, 400),
                ),
              ],
              '',
              fullRect(88, 520),
            ),
          ],
          '',
          fullRect(0, 608),
        ),
      ],
      '',
      fullRect(0, 608),
    );

    const summaryReport = await runWithFakeDom(summaryThenFull);

    assert.equal(summaryReport.isPassed, true, formatVerifyReport(summaryReport));

    // Case 2: full-bleed surface IS first visible block with 24px gap AND table cell overflows vertically.
    const gapAndOverflow = new LayoutMockNode(
      'div',
      {},
      [
        new LayoutMockNode(
          'main',
          { 'data-mechane-page': 'workspace', 'data-page-viewport': '' },
          [
            new LayoutMockNode('div', { 'data-mechane-tab-bar': 'top' }, [], '', fullRect(48, 40)),
            new LayoutMockNode(
              'div',
              { role: 'tabpanel' },
              [
                new LayoutMockNode(
                  'div',
                  { 'data-mechane-block': 'surface', 'data-mechane-bleed': 'full' },
                  [
                    new LayoutMockNode(
                      'table',
                      { 'data-mechane-table': '' },
                      [
                        new LayoutMockNode(
                          'tbody',
                          {},
                          [
                            new LayoutMockNode(
                              'tr',
                              {},
                              [new LayoutMockNode('td', {}, [], 'Overflowing cell', fullRect(112, 48), 80, 48)],
                              '',
                              fullRect(112, 48),
                            ),
                          ],
                          '',
                          fullRect(112, 48),
                        ),
                      ],
                      '',
                      fullRect(112, 48),
                    ),
                  ],
                  '',
                  fullRect(112, 400),
                ),
              ],
              '',
              fullRect(88, 424),
            ),
          ],
          '',
          fullRect(0, 512),
        ),
      ],
      '',
      fullRect(0, 512),
    );

    const gapReport = await runWithFakeDom(gapAndOverflow);
    const gapCodes = new Set(gapReport.violations.map((violation) => violation.code));

    assert.ok(
      gapCodes.has('flush-tab-to-full-bleed-gap'),
      `Expected gap violation, got: ${JSON.stringify([...gapCodes])}`,
    );
    assert.ok(
      gapCodes.has('table-cell-overflow'),
      `Expected table-cell-overflow, got: ${JSON.stringify([...gapCodes])}`,
    );
  });

  await test('verifyMechaneRoutes checks every route, clicks every tab, and verifies revisit no-flash', async () => {
    class ClickableMockNode extends MockNode {
      private readonly onClickHandler: (() => void) | undefined;

      constructor(
        tagName: string,
        attrs: AttrMap = {},
        children: ReadonlyArray<MockNode> = [],
        text = '',
        onClickHandler?: () => void,
      ) {
        super(tagName, attrs, children, text);
        this.onClickHandler = onClickHandler;
      }

      click(): void {
        this.onClickHandler?.();
      }
    }

    const visits = new Map<string, number>();
    let unmountedCount = 0;

    function buildTabbedRoute(hasTab2Violation: boolean, flashOnRevisit: boolean) {
      let activeTab: 'overview' | 'logs' = 'overview';

      const panelNode = el('div', { role: 'tabpanel' }, [el('p', {}, [], 'Clean overview panel')]);

      const tab1 = new ClickableMockNode('button', { 'role': 'tab', 'aria-selected': 'true' }, [], 'Overview');
      const tab2 = new ClickableMockNode('button', { 'role': 'tab', 'aria-selected': 'false' }, [], 'Logs', () => {
        activeTab = 'logs';
        (tab1.attributes as Map<string, string>).set('aria-selected', 'false');
        (tab2.attributes as Map<string, string>).set('aria-selected', 'true');
        panelNode.children.length = 0;
        const child = hasTab2Violation ? el('p', {}, [], 'Loading logs…') : el('p', {}, [], 'Log stream ready');
        child.parentElement = panelNode;
        panelNode.children.push(child);
      });

      const children: MockNode[] = [
        el('header', { 'data-mechane-toolbar': '' }, [el('button', { 'data-mechane-page-action': '' }, [], 'Export')]),
        el('div', { 'data-mechane-tab-bar': 'top' }, [el('div', { role: 'tablist' }, [tab1, tab2])]),
        panelNode,
      ];

      if (flashOnRevisit) {
        children.push(el('div', { 'data-mechane-placeholder': '' }, []));
      }

      return {
        get activeTab() {
          return activeTab;
        },
        container: el('div', {}, [
          el('main', { 'data-mechane-page': 'workspace', 'data-page-viewport': '' }, children),
        ]) as unknown as HTMLElement,
      };
    }

    // Passing matrix with tab switching + warm revisit
    const passReport = await assertMechaneRoutes({
      routes: [
        { path: '/runs', label: 'Runs' },
        { path: '/runs/42', label: 'Run 42' },
      ],
      checkNavigationNoFlash: true,
      renderRoute: async (path) => {
        visits.set(path, (visits.get(path) ?? 0) + 1);
        const built = buildTabbedRoute(false, false);

        return {
          container: built.container,
          unmount: () => {
            unmountedCount += 1;
          },
        };
      },
    });

    assert.equal(passReport.isPassed, true);
    assert.equal(passReport.routesChecked, 2);
    assert.equal(passReport.tabsChecked, 4);
    assert.equal(passReport.totalViolations, 0);
    assert.equal(visits.get('/runs'), 2);
    assert.equal(visits.get('/runs/42'), 2);
    assert.equal(unmountedCount, 4);
    assert.equal(formatVerifyRoutesReport(passReport), '');

    // Failing matrix: violation inside tab 2 + flash on revisit
    const failVisits = new Map<string, number>();
    const failReport = await verifyMechaneRoutes({
      routes: [{ path: '/runs/42', label: 'Run 42' }],
      checkNavigationNoFlash: true,
      renderRoute: async (path) => {
        const count = (failVisits.get(path) ?? 0) + 1;
        failVisits.set(path, count);
        const built = buildTabbedRoute(true, count > 1);

        return { container: built.container, unmount: () => undefined };
      },
    });

    assert.equal(failReport.isPassed, false);
    assert.equal(failReport.totalViolations, 2);
    const formatted = formatVerifyRoutesReport(failReport);

    assert.match(formatted, /Run 42 \(\/runs\/42\)/);
    assert.match(formatted, /\[tab: Logs\] \[visible-loading-text\]/);
    assert.match(formatted, /\[revisit\] \[navigation-flash\]/);

    await assert.rejects(
      async () =>
        assertMechaneRoutes({
          routes: [{ path: '/runs/42' }],
          renderRoute: async () => ({ container: buildTabbedRoute(true, false).container, unmount: () => undefined }),
        }),
      /visible-loading-text/,
    );
  });
});
