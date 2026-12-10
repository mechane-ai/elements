import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, test } from 'node:test';
import { checkElementsPaths } from '../bin/mechane-elements-check.mjs';
import { formatVerifyReport, verifyMechaneDocument, verifyMechaneRoutes } from '../packages/verify/src/index.ts';

function withTempWorkspace(files: Readonly<Record<string, string>>, run: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'mechane-01310-hardening-'));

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

await describe('0.131.0 hardening — AST checker loophole closures', async () => {
  await test('catches JSXSpreadAttribute inline, conditional, logical, and local const overrides plus createElement props', () => {
    withTempWorkspace(
      {
        'src/spreads.tsx': `
          import React, { createElement } from 'react';
          import { Button } from '@mechane-ai/elements';
          import { WorkspacePage } from '@mechane-ai/elements/layout';

          const localBadProps = {
            style: { margin: 12 },
            className: 'local-override',
            'data-mechane-surface': 'forged',
          };

          export function SpreadBypasses({ flag }: { readonly flag: boolean }) {
            return (
              <div>
                <Button {...{ style: { padding: 37 }, className: 'custom', 'data-mechane-page': 'workspace' }}>
                  Inline spread
                </Button>
                <Button {...localBadProps}>Local const spread</Button>
                <WorkspacePage {...(flag ? { content: <div /> } : { bleed: 'inset' })} title="T" />
                <div {...(flag && { style: { gap: 4 } })} />
                {React.createElement('div', { style: { padding: 8 }, className: 'ce-class', 'data-mechane-block': 'x' })}
                {createElement(Button, { style: { margin: 4 }, 'data-mechane-toolbar': '' }, 'Direct CE')}
              </div>
            );
          }
        `,
      },
      (dir) => {
        const report = checkElementsPaths(['src/spreads.tsx'], { cwd: dir });
        const byRule = (rule: string) => report.errors.filter((error) => error.rule === rule);

        assert.equal(byRule('mechane/no-inline-style').length, 5, JSON.stringify(report.errors, null, 2));
        assert.equal(byRule('mechane/no-style-override').length, 3, JSON.stringify(report.errors, null, 2));
        assert.equal(byRule('mechane/no-reserved-markers').length, 4, JSON.stringify(report.errors, null, 2));
        assert.equal(byRule('mechane/closed-page-body').length, 2, JSON.stringify(report.errors, null, 2));
      },
    );
  });

  await test('catches spread-forged columns ({ ...tableColumns.text(...), cell: ... }) in arrays, DataTable, and collectionSurface', () => {
    withTempWorkspace(
      {
        'src/forged-columns.tsx': `
          import { collectionSurface, DataTable, tableColumns } from '@mechane-ai/elements/collections';

          type Row = { readonly id: string; readonly name: string };

          const forgedSingle = {
            ...tableColumns.text<Row>({ id: 'name', label: 'Name', text: (r) => r.name }),
            cell: () => null,
          };

          const surfaceCols = [
            tableColumns.primary<Row>({ id: 'id', label: 'ID', text: (r) => r.id }),
            { id: 'raw', label: 'Raw', cell: () => null },
          ];

          export const surface = collectionSurface<Row, ReadonlyArray<Row>>({
            data: (rows) => rows,
            columns: surfaceCols,
            getRowId: (r) => r.id,
            rowAction: { href: (r) => '/items/' + r.id },
          });

          export function TableView() {
            return (
              <DataTable
                caption="Items"
                rows={[]}
                columns={[
                  forgedSingle,
                  { ...tableColumns.text<Row>({ id: 'inline', label: 'Inline', text: (r) => r.name }), cell: () => null },
                ]}
                getRowId={(r: Row) => r.id}
                rowAction={{ mode: 'static', reason: 'Reference breakdown table without row navigation' }}
                query={{ mode: 'static', reason: 'Small static reference table' }}
              />
            );
          }
        `,
      },
      (dir) => {
        const report = checkElementsPaths(['src/forged-columns.tsx'], { cwd: dir });
        const closedErrors = report.errors.filter((error) => error.rule === 'mechane/closed-page-body');

        assert.equal(closedErrors.length, 3, JSON.stringify(report.errors, null, 2));
        assert.ok(closedErrors.every((error) => /raw table column objects/i.test(error.message)));
      },
    );
  });

  await test('allows local CSS wrapper import that only imports @mechane-ai/elements/styles.css and rejects custom rules', () => {
    withTempWorkspace(
      {
        'src/styles.css': "/* Entry wrapper */\n@import '@mechane-ai/elements/styles.css';\n",
        'src/custom.css': "@import '@mechane-ai/elements/styles.css';\n.card { padding: 16px; }\n",
        'src/ok-entry.tsx': "import './styles.css';\nexport const ok = true;\n",
        'src/bad-entry.tsx': "import './custom.css';\nexport const bad = true;\n",
        'src/missing-entry.tsx': "import './nonexistent.css';\nexport const missing = true;\n",
      },
      (dir) => {
        const report = checkElementsPaths(['src'], { cwd: dir });
        const cssErrors = report.errors.filter((error) => error.rule === 'mechane/no-consumer-stylesheet');

        assert.ok(!cssErrors.some((error) => error.file === 'src/styles.css'), JSON.stringify(cssErrors));
        assert.ok(!cssErrors.some((error) => error.file === 'src/ok-entry.tsx'), JSON.stringify(cssErrors));
        assert.ok(
          cssErrors.some((error) => error.file === 'src/custom.css'),
          JSON.stringify(cssErrors),
        );
        assert.ok(
          cssErrors.some((error) => error.file === 'src/bad-entry.tsx'),
          JSON.stringify(cssErrors),
        );
        assert.ok(
          cssErrors.some((error) => error.file === 'src/missing-entry.tsx'),
          JSON.stringify(cssErrors),
        );
      },
    );
  });
});

await describe('0.131.0 hardening — DOM & route verifier loophole closures', async () => {
  await test('verifyMechaneDocument rejects raw <main> without [data-mechane-page] and unowned siblings next to owned surfaces', () => {
    // 1. Raw <main> with no [data-mechane-page]
    const rawMain = el('div', {}, [el('main', {}, [el('h1', {}, [], 'Page'), el('p', {}, [], 'Custom body')])]);
    const rawMainReport = verifyMechaneDocument(asParentNode(rawMain));

    assert.equal(rawMainReport.isPassed, false);
    assert.ok(
      rawMainReport.violations.some((v) => v.code === 'unowned-page-content'),
      formatVerifyReport(rawMainReport),
    );

    // 2. Unowned sibling inside an arbitrary wrapper next to an owned surface
    const wrappedSibling = el('div', {}, [
      el('main', {}, [
        el('div', { 'data-mechane-page': 'workspace' }, [
          el('div', {}, [
            el(
              'div',
              {
                'data-mechane-block': 'surface',
                'data-mechane-surface-owner': 'page',
                'data-mechane-surface-kind': 'detail',
              },
              [],
              'Owned surface',
            ),
            el('section', {}, [el('p', {}, [], 'Sneaky unowned sibling inside wrapper')]),
          ]),
        ]),
      ]),
    ]);
    const wrappedSiblingReport = verifyMechaneDocument(asParentNode(wrappedSibling));

    assert.equal(wrappedSiblingReport.isPassed, false);
    assert.ok(
      wrappedSiblingReport.violations.some((v) => v.code === 'unowned-page-content'),
      formatVerifyReport(wrappedSiblingReport),
    );

    // 3. Unowned sibling directly inside <main> next to [data-mechane-page]
    const mainSibling = el('div', {}, [
      el('main', {}, [
        el('div', { 'data-mechane-page': 'workspace' }, [
          el('div', { 'data-mechane-block': 'surface', 'data-mechane-surface-owner': 'page' }, [], 'Owned'),
        ]),
        el('div', {}, [el('p', {}, [], 'Unowned sibling in main')]),
      ]),
    ]);
    const mainSiblingReport = verifyMechaneDocument(asParentNode(mainSibling));

    assert.equal(mainSiblingReport.isPassed, false);
    assert.ok(
      mainSiblingReport.violations.some((v) => v.code === 'unowned-page-content'),
      formatVerifyReport(mainSiblingReport),
    );

    // 4. Legitimate transparent PageLayout + PageHost + AsyncRegion hierarchy passes with 0 violations
    const compliantNested = el('div', {}, [
      el('main', {}, [
        el('div', {}, [
          el('div', {}, [el('div', { 'data-mechane-toolbar': '' }, [el('h1', {}, [], 'Runs')])]),
          el('div', { 'data-page-viewport': '' }, [
            el('div', { 'data-mechane-page': 'workspace' }, [
              el('div', { 'data-mechane-read-state': 'ready' }, [
                el('div', {}, [
                  el('div', {}, [
                    el('div', { 'data-mechane-identity-band': '' }, [el('dl', { 'data-mechane-fact-list': '' }, [])]),
                    el(
                      'div',
                      {
                        'data-mechane-block': 'surface',
                        'data-mechane-surface-owner': 'page',
                        'data-mechane-surface-kind': 'detail',
                      },
                      [],
                      'Owned details',
                    ),
                  ]),
                ]),
              ]),
            ]),
          ]),
        ]),
      ]),
    ]);
    const compliantReport = verifyMechaneDocument(asParentNode(compliantNested));

    assert.equal(compliantReport.isPassed, true, formatVerifyReport(compliantReport));
  });

  await test('verifyMechaneDocument flags raw <a> in page header/toolbar while allowing canonical buttons and breadcrumbs', () => {
    const rawHeaderLink = el('div', {}, [
      el('main', { 'data-mechane-page': 'workspace' }, [
        el('header', { 'data-mechane-toolbar': '' }, [
          el('h1', {}, [], 'Runs'),
          el('a', { href: '/custom-docs' }, [], 'Raw docs link'),
        ]),
        el('div', { 'data-mechane-block': 'surface', 'data-mechane-surface-owner': 'page' }, [], 'Table'),
      ]),
    ]);
    const badReport = verifyMechaneDocument(asParentNode(rawHeaderLink));

    assert.equal(badReport.isPassed, false);
    assert.ok(
      badReport.violations.some((v) => v.code === 'raw-toolbar-link'),
      formatVerifyReport(badReport),
    );

    const compliantHeader = el('div', {}, [
      el('main', { 'data-mechane-page': 'record' }, [
        el('div', { 'data-mechane-toolbar': '' }, [
          el('nav', { 'aria-label': 'Breadcrumb' }, [
            el('a', { href: '/runs' }, [], 'Runs'),
            el('h1', { 'aria-current': 'page' }, [], 'Run 42'),
          ]),
          el(
            'a',
            { 'href': '/docs', 'data-mechane-page-action': '', 'data-mechane-action-appearance': 'button' },
            [],
            'Open guide',
          ),
        ]),
        el('div', { 'data-mechane-block': 'surface', 'data-mechane-surface-owner': 'page' }, [], 'Details'),
      ]),
    ]);
    const goodReport = verifyMechaneDocument(asParentNode(compliantHeader));

    assert.equal(goodReport.isPassed, true, formatVerifyReport(goodReport));
  });

  await test('verifyMechaneDocument verifies host-owned chart aria-labelledby resolves to a visible heading or tab', () => {
    // Dangling aria-labelledby must fail
    const danglingChart = el('div', {}, [
      el('main', { 'data-mechane-page': 'workspace' }, [
        el('div', { 'data-mechane-tab-bar': 'top' }, [
          el('div', { role: 'tablist' }, [
            el('button', { 'id': 'tab-loss', 'role': 'tab', 'aria-selected': 'true' }, [], 'Loss'),
          ]),
        ]),
        el('div', { role: 'tabpanel' }, [
          el(
            'figure',
            { 'data-mechane-chart': '', 'data-mechane-chart-header-owner': 'host', 'aria-labelledby': 'missing-id' },
            [el('svg', {}, [])],
          ),
        ]),
      ]),
    ]);
    const danglingReport = verifyMechaneDocument(asParentNode(danglingChart));

    assert.equal(danglingReport.isPassed, false);
    assert.ok(
      danglingReport.violations.some((v) => v.code === 'chart-header-owner-missing'),
      formatVerifyReport(danglingReport),
    );

    // Valid aria-labelledby resolving to visible active tab passes
    const validChart = el('div', {}, [
      el('main', { 'data-mechane-page': 'workspace' }, [
        el('div', { 'data-mechane-tab-bar': 'top' }, [
          el('div', { role: 'tablist' }, [
            el('button', { 'id': 'tab-loss', 'role': 'tab', 'aria-selected': 'true' }, [], 'Loss'),
          ]),
        ]),
        el('div', { role: 'tabpanel' }, [
          el(
            'figure',
            { 'data-mechane-chart': '', 'data-mechane-chart-header-owner': 'host', 'aria-labelledby': 'tab-loss' },
            [el('svg', {}, [])],
          ),
        ]),
      ]),
    ]);
    const validReport = verifyMechaneDocument(asParentNode(validChart));

    assert.equal(validReport.isPassed, true, formatVerifyReport(validReport));
  });

  await test('verifyMechaneRoutes exercises tabs before rail navigation and preserves stateful session history for back revisits', async () => {
    const history: string[] = [];
    const backDestinations: string[] = [];

    function renderAppRoute(path: string, isInertRail = false): HTMLElement {
      const area = path.startsWith('/analysis') ? 'analysis' : 'runs';
      const panel1 = el('div', { id: 'p1', role: 'tabpanel' }, [el('p', {}, [], `${path} overview`)]);
      const panel2 = el('div', { id: 'p2', role: 'tabpanel', hidden: '' }, [el('p', {}, [], `${path} details`)]);
      const tab1 = el('button', { 'role': 'tab', 'aria-selected': 'true', 'aria-controls': 'p1' }, [], 'Overview');
      const tab2 = el(
        'button',
        { 'role': 'tab', 'aria-selected': 'false', 'aria-controls': 'p2' },
        [],
        'Details',
        () => {
          tab1.setAttribute('aria-selected', 'false');
          tab2.setAttribute('aria-selected', 'true');
          panel1.setAttribute('hidden', '');
          panel2.removeAttribute('hidden');
        },
      );

      const main = el('main', { 'data-mechane-page': 'workspace', 'data-page-viewport': '' }, [
        el('div', { 'data-mechane-tab-bar': 'top' }, [el('div', { role: 'tablist' }, [tab1, tab2])]),
        panel1,
        panel2,
      ]);
      const sidebar = el('div', { 'data-mechane-sidebar-area': area }, [el('a', { href: path }, [], area)]);
      const runsLink = el(
        'a',
        { href: '/runs', ...(area === 'runs' && { 'aria-current': 'location' }) },
        [],
        'Runs',
        () => {
          if (isInertRail) {
            return;
          }

          history.push('/runs');
          shell.setAttribute('data-mechane-active-area', 'runs');
          sidebar.setAttribute('data-mechane-sidebar-area', 'runs');
          main.children.length = 0; // Simulates unmounting previous route's tabs on rail navigation!
          const replaced = el('p', {}, [], 'Switched to runs');
          replaced.parentElement = main;
          main.children.push(replaced);
        },
      );
      const analysisLink = el(
        'a',
        { href: '/analysis', ...(area === 'analysis' && { 'aria-current': 'location' }) },
        [],
        'Analysis',
        () => {
          if (isInertRail) {
            return;
          }

          history.push('/analysis');
          shell.setAttribute('data-mechane-active-area', 'analysis');
          sidebar.setAttribute('data-mechane-sidebar-area', 'analysis');
          main.children.length = 0; // Simulates unmounting previous route's tabs on rail navigation!
          const replaced = el('p', {}, [], 'Switched to analysis');
          replaced.parentElement = main;
          main.children.push(replaced);
        },
      );
      const shell = el('div', { 'data-mechane-shell': '', 'data-mechane-active-area': area }, [
        el('nav', { 'data-mechane-rail': '' }, [runsLink, analysisLink]),
        sidebar,
        main,
      ]);

      return asHtmlElement(el('div', {}, [shell]));
    }

    const report = await verifyMechaneRoutes({
      routes: [
        { path: '/runs', label: 'Runs' },
        { path: '/analysis', label: 'Analysis' },
      ],
      checkNavigationNoFlash: true,
      session: {
        navigate: (path) => {
          history.push(path);

          return renderAppRoute(path);
        },
        back: () => {
          history.pop();
          const prev = history.at(-1) ?? '/runs';
          backDestinations.push(prev);

          return renderAppRoute(prev);
        },
      },
    });

    assert.equal(report.isPassed, true, JSON.stringify(report.results, null, 2));
    assert.equal(report.tabsChecked, 4);
    assert.deepEqual(backDestinations, ['/runs']);
  });

  await test('publish-public.mts allowlists primitive-admission contract and CODEOWNERS', () => {
    const repoRoot = resolve(import.meta.dirname, '..');
    const publishSource = readFileSync(join(repoRoot, 'scripts/publish-public.mts'), 'utf8');

    assert.ok(existsSync(join(repoRoot, '.contracts/primitive-admission/CONTRACT.md')));
    assert.ok(existsSync(join(repoRoot, '.github/CODEOWNERS')));
    assert.match(publishSource, /'\.contracts\/primitive-admission\/CONTRACT\.md'/);
    assert.match(publishSource, /'\.github\/CODEOWNERS'/);
  });
});
