import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, test } from 'node:test';
import type { TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import type { Catalog } from '../bin/catalog.d.mts';
import { lookup } from '../bin/mechane-elements-catalog.mjs';
import { checkElementsPaths } from '../bin/mechane-elements-check.mjs';
import {
  verifyDraftRetention,
  verifyMechaneRoutes,
  verifyMutationLock,
  verifyNavigationNoFlash,
} from '../packages/verify/src/index.ts';

const SOURCE_CATALOG_URL = pathToFileURL(
  resolve(import.meta.dirname, '..', 'bin', 'mechane-elements-catalog.mjs'),
).href;
const EXIT_SUCCESS = 0;

type AttrMap = Readonly<Record<string, string>>;

function toCamelDataKey(attributeName: string): string {
  return attributeName.slice('data-'.length).replaceAll(/-([a-z])/g, (_, char: string) => char.toUpperCase());
}

function matchesSimpleSelector(node: MockElement, selector: string): boolean {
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

function matchesCompoundSelector(node: MockElement, selector: string): boolean {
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

class MockElement {
  readonly tagName: string;
  readonly attributes: Map<string, string>;
  readonly dataset: Record<string, string>;
  readonly children: MockElement[] = [];
  readonly text: string;
  parentElement: MockElement | null = null;
  private readonly onClickHandler: (() => void) | undefined;

  constructor(
    tagName: string,
    attrs: AttrMap = {},
    children: ReadonlyArray<MockElement> = [],
    text = '',
    onClickHandler?: () => void,
  ) {
    this.tagName = tagName.toLowerCase();
    this.attributes = new Map(Object.entries(attrs));
    this.dataset = {};

    for (const [key, value] of this.attributes) {
      if (key.startsWith('data-')) {
        this.dataset[toCamelDataKey(key)] = value;
      }
    }

    this.text = text;
    this.onClickHandler = onClickHandler;

    for (const child of children) {
      child.parentElement = this;
      this.children.push(child);
    }
  }

  get textContent(): string {
    return [this.text, ...this.children.map((child) => child.textContent)].join('');
  }

  get previousElementSibling(): MockElement | null {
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

    if (name.startsWith('data-')) {
      this.dataset[toCamelDataKey(name)] = value;
    }
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);

    if (name.startsWith('data-')) {
      delete this.dataset[toCamelDataKey(name)];
    }
  }

  click(): void {
    this.onClickHandler?.();
  }

  matches(selectorList: string): boolean {
    return selectorList.split(',').some((selector) => matchesCompoundSelector(this, selector));
  }

  closest(selectorList: string): MockElement | null {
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

  contains(other: MockElement): boolean {
    let current: MockElement | null = other;

    while (current !== null) {
      if (current === this) {
        return true;
      }

      current = current.parentElement;
    }

    return false;
  }

  querySelectorAll(selectorList: string): ReadonlyArray<MockElement> {
    const matched: MockElement[] = [];

    const visit = (node: MockElement): void => {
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

  querySelector(selectorList: string): MockElement | null {
    return this.querySelectorAll(selectorList)[0] ?? null;
  }
}

function el(
  tag: string,
  attrs: AttrMap = {},
  children: ReadonlyArray<MockElement> = [],
  text = '',
  onClickHandler?: () => void,
): MockElement {
  return new MockElement(tag, attrs, children, text, onClickHandler);
}

function asHtmlElement(node: MockElement): HTMLElement {
  return node as unknown as HTMLElement;
}

async function createFixtureProject(context: TestContext, files: Readonly<Record<string, string>>): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'mechane-01300-test-'));

  context.after(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  for (const [name, content] of Object.entries(files)) {
    const target = join(directory, name);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, 'utf8');
  }

  return directory;
}

await describe('0.130.0 provenance-aware AST checker', async () => {
  await test('flags <E.Button>Refresh</E.Button> and aliased <B>Refresh</B> while ignoring non-elements Button', async (context) => {
    const directory = await createFixtureProject(context, {
      'namespace-and-alias.tsx': [
        "import * as E from '@mechane-ai/elements';",
        "import { Button as B } from '@mechane-ai/elements';",
        'export function BadButtons() {',
        '  return (',
        '    <div>',
        '      <E.Button>Refresh</E.Button>',
        '      <B>Reload</B>',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
      'custom-import.tsx': [
        "import { Button } from './custom';",
        'export function CustomButtonView() {',
        '  return <Button>Refresh</Button>;',
        '}',
      ].join('\n'),
      'local-decl.tsx': [
        'function Button({ children }: { readonly children: string }) {',
        '  return <span>{children}</span>;',
        '}',
        'export function LocalButtonView() {',
        '  return <Button>Refresh</Button>;',
        '}',
      ].join('\n'),
    });

    const badReport = checkElementsPaths(['namespace-and-alias.tsx'], { cwd: directory });
    const badRefreshErrors = badReport.errors.filter((err) => err.rule === 'mechane/no-refresh-button');

    assert.equal(badRefreshErrors.length, 2, `Expected 2 refresh errors, got: ${JSON.stringify(badReport.errors)}`);

    const customReport = checkElementsPaths(['custom-import.tsx'], { cwd: directory });

    assert.equal(
      customReport.errors.length,
      0,
      `Expected zero errors for ./custom Button, got: ${JSON.stringify(customReport.errors)}`,
    );

    const localReport = checkElementsPaths(['local-decl.tsx'], { cwd: directory });

    assert.equal(
      localReport.errors.length,
      0,
      `Expected zero errors for local Button declaration, got: ${JSON.stringify(localReport.errors)}`,
    );
  });

  await test('counts @mechane-ai/elements/unsafe/plot and tableColumns.unsafeCell toward --max-unsafe budget', async (context) => {
    const directory = await createFixtureProject(context, {
      'unsafe-plot.tsx': [
        "import { Plot } from '@mechane-ai/elements/unsafe/plot';",
        'export const CustomPlot = () => <Plot reason="Custom kernel density plot not in typed charts" />;',
      ].join('\n'),
      'unsafe-cell.tsx': [
        "import { tableColumns } from '@mechane-ai/elements/collections';",
        'type Row = { readonly id: string; readonly name: string };',
        'export const cols = [',
        "  tableColumns.primary<Row>({ id: 'name', label: 'Name', text: (r) => r.name }),",
        "  tableColumns.unsafeCell<Row>({ id: 'custom', label: 'Custom', reason: 'Bespoke sparkline canvas cell', cell: () => null }),",
        '];',
      ].join('\n'),
      'custom-table-cols.tsx': [
        "import { tableColumns } from './local-columns';",
        "export const cols = [tableColumns.unsafeCell({ id: 'x', label: 'X' })];",
      ].join('\n'),
    });

    const passReport = checkElementsPaths(['unsafe-plot.tsx', 'unsafe-cell.tsx', 'custom-table-cols.tsx'], {
      cwd: directory,
      maxUnsafe: 2,
    });

    assert.equal(
      passReport.unsafeRefs.length,
      2,
      `Expected 2 unsafe refs, got: ${JSON.stringify(passReport.unsafeRefs)}`,
    );
    assert.equal(
      passReport.errors.length,
      0,
      `Expected pass at maxUnsafe=2, got: ${JSON.stringify(passReport.errors)}`,
    );

    const failReport = checkElementsPaths(['unsafe-plot.tsx', 'unsafe-cell.tsx', 'custom-table-cols.tsx'], {
      cwd: directory,
      maxUnsafe: 1,
    });
    const budgetErrors = failReport.errors.filter((err) => err.rule === 'mechane/no-unsafe-import');

    assert.equal(
      budgetErrors.length,
      2,
      `Expected 2 budget errors at maxUnsafe=1, got: ${JSON.stringify(budgetErrors)}`,
    );
  });

  await test('flags mechane/no-duplicate-descriptor-id with zero false positives', async (context) => {
    const directory = await createFixtureProject(context, {
      'dups.tsx': [
        "import { CollectionPage, tableColumns } from '@mechane-ai/elements/collections';",
        "import { WorkspacePage } from '@mechane-ai/elements/layout';",
        'type Row = { readonly id: string; readonly name: string };',
        'export function DuplicateDescriptors() {',
        '  const filters = [',
        "    { id: 'status', label: 'Status' },",
        "    { id: 'status', label: 'State' },",
        '  ];',
        '  return (',
        '    <div>',
        '      <WorkspacePage',
        '        title="Runs"',
        '        actions={[',
        "          { id: 'export', kind: 'local', label: 'Export', onAction: () => undefined },",
        "          { id: 'export', kind: 'local', label: 'Download', onAction: () => undefined },",
        '        ]}',
        '        body={{',
        "          kind: 'tabs',",
        "          label: 'Views',",
        '          tabs: [',
        "            { id: 'overview', label: 'Overview', content: { kind: 'single', surface: <div /> } },",
        "            { id: 'overview', label: 'Summary', content: { kind: 'single', surface: <div /> } },",
        '          ],',
        '        }}',
        '      />',
        '      <CollectionPage',
        '        title="Jobs"',
        '        filters={filters}',
        '        columns={[',
        "          tableColumns.primary<Row>({ id: 'name', label: 'Name', text: (r) => r.name }),",
        "          tableColumns.text<Row>({ id: 'name', label: 'Alias', text: (r) => r.name }),",
        '        ]}',
        '      />',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
      'clean.tsx': [
        "import { tableColumns } from '@mechane-ai/elements/collections';",
        'type Row = { readonly id: string; readonly name: string };',
        'export const columns = [',
        "  tableColumns.primary<Row>({ id: 'name', label: 'Name', text: (r) => r.name }),",
        "  tableColumns.text<Row>({ id: 'id', label: 'ID', text: (r) => r.id }),",
        '];',
        'export const items = [',
        "  { id: 'overview', label: 'Overview' },",
        "  { id: 'logs', label: 'Logs' },",
        '];',
      ].join('\n'),
    });

    const dupReport = checkElementsPaths(['dups.tsx'], { cwd: directory });
    const dupErrors = dupReport.errors.filter((err) => err.rule === 'mechane/no-duplicate-descriptor-id');

    assert.equal(dupErrors.length, 4, `Expected 4 duplicate id errors, got: ${JSON.stringify(dupErrors)}`);

    for (const err of dupErrors) {
      assert.match(err.message, /Fix:/);
    }

    const cleanReport = checkElementsPaths(['clean.tsx'], { cwd: directory });

    assert.equal(
      cleanReport.errors.filter((err) => err.rule === 'mechane/no-duplicate-descriptor-id').length,
      0,
      `Unexpected duplicate id error on clean file: ${JSON.stringify(cleanReport.errors)}`,
    );
  });

  await test('flags mechane/no-async-sync-action on onSelect, onNavigate, and kind:"local" onAction with zero false positives', async (context) => {
    const directory = await createFixtureProject(context, {
      'bad-async.tsx': [
        "import { SidebarSwitcher, WorkspacePage } from '@mechane-ai/elements/layout';",
        'export function BadAsyncActions() {',
        '  const navAction = { kind: "navigation", label: "Runs", href: "/runs", onNavigate: async () => { await Promise.resolve(); } };',
        '  return (',
        '    <div>',
        '      <SidebarSwitcher',
        '        label="Workspace"',
        '        title="Prod"',
        '        value="a"',
        '        options={[{ value: "a", label: "Alpha" }]}',
        '        onSelect={async () => { await Promise.resolve(); }}',
        '      />',
        '      <WorkspacePage',
        '        title="Runs"',
        "        action={{ kind: 'local', label: 'Archive', onAction: async () => { await Promise.resolve(); } }}",
        '        actions={[navAction]}',
        '        body={{',
        "          kind: 'single',",
        '          surface: <div />,',
        '        }}',
        '      />',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
      'clean-async.tsx': [
        "import { SidebarSwitcher, WorkspacePage } from '@mechane-ai/elements/layout';",
        "import { CustomPicker } from './custom-picker';",
        'export function CleanActions() {',
        '  return (',
        '    <div>',
        '      <SidebarSwitcher',
        '        label="Workspace"',
        '        title="Prod"',
        '        value="a"',
        '        options={[{ value: "a", label: "Alpha" }]}',
        '        onSelect={() => undefined}',
        '      />',
        '      <WorkspacePage',
        '        title="Runs"',
        "        action={{ kind: 'mutate', label: 'Archive', onAction: async () => { await Promise.resolve(); } }}",
        "        body={{ kind: 'single', surface: <CustomPicker onSelect={async () => { await Promise.resolve(); }} /> }}",
        '      />',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
    });

    const badReport = checkElementsPaths(['bad-async.tsx'], { cwd: directory });
    const asyncErrors = badReport.errors.filter((err) => err.rule === 'mechane/no-async-sync-action');

    assert.equal(asyncErrors.length, 3, `Expected 3 no-async-sync-action errors, got: ${JSON.stringify(asyncErrors)}`);

    for (const err of asyncErrors) {
      assert.match(err.message, /Fix:/);
      assert.match(err.message, /MutationButton/);
    }

    const cleanReport = checkElementsPaths(['clean-async.tsx'], { cwd: directory });

    assert.equal(
      cleanReport.errors.filter((err) => err.rule === 'mechane/no-async-sync-action').length,
      0,
      `Unexpected no-async-sync-action error on clean file: ${JSON.stringify(cleanReport.errors)}`,
    );
  });

  await test('tracks destructured/aliased unsafeCell, treats /charts/plot as unsafe, and scopes async/duplicate rules to elements provenance', async (context) => {
    const directory = await createFixtureProject(context, {
      'destructured-unsafe.tsx': [
        "import { tableColumns } from '@mechane-ai/elements/collections';",
        'const { unsafeCell } = tableColumns;',
        'const { unsafeCell: renamedUnsafe } = tableColumns;',
        'const aliasedUnsafe = tableColumns.unsafeCell;',
        'export const cols = [',
        "  unsafeCell({ id: 'a', label: 'A', cell: () => null }),",
        "  renamedUnsafe({ id: 'b', label: 'B', reason: 'Custom canvas rendering cell', cell: () => null }),",
        "  aliasedUnsafe({ id: 'c', label: 'C', reason: 'Legacy micro-chart cell', cell: () => null }),",
        '];',
      ].join('\n'),
      'deprecated-charts-plot.tsx': [
        "import { Plot } from '@mechane-ai/elements/charts/plot';",
        'export const LegacyPlot = () => <Plot reason="Legacy plot migration before moving to typed chart" />;',
      ].join('\n'),
      'foreign-no-elements.ts': [
        'export const foreignHandler = { onSelect: async () => {}, onNavigate: async () => {}, kind: "local", onAction: async () => {} };',
        'export const items = [{ id: "dup", name: "A" }, { id: "dup", name: "B" }];',
        'export const cart = { items: [{ id: "sku-1" }, { id: "sku-1" }] };',
      ].join('\n'),
      'mixed-elements-foreign.tsx': [
        "import { Button } from '@mechane-ai/elements';",
        "import { CustomPicker } from './custom-picker';",
        'export const foreignConfig = { onSelect: async () => {} };',
        'export const domainItems = [{ id: "sku-1" }, { id: "sku-1" }];',
        'export const domainCart = { items: [{ id: "sku-1" }, { id: "sku-1" }] };',
        'export function MixedView() {',
        '  return (',
        '    <div>',
        '      <Button>Save</Button>',
        '      <CustomPicker config={{ onSelect: async () => {} }} items={[{ id: "x" }, { id: "x" }]} />',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
    });

    // 1. Destructured & aliased tableColumns.unsafeCell cannot bypass unsafeRefs or reason checks
    const destructuredReport = checkElementsPaths(['destructured-unsafe.tsx'], { cwd: directory, maxUnsafe: 2 });
    const reasonErrors = destructuredReport.errors.filter((err) => err.rule === 'mechane/no-unsafe-without-reason');
    const budgetErrors = destructuredReport.errors.filter((err) => err.rule === 'mechane/no-unsafe-import');

    assert.equal(destructuredReport.unsafeRefs.length, 3);
    assert.equal(reasonErrors.length, 1);
    assert.equal(budgetErrors.length, 3);

    // 2. Deprecated @mechane-ai/elements/charts/plot counts toward --max-unsafe budget
    const plotFail = checkElementsPaths(['deprecated-charts-plot.tsx'], { cwd: directory, maxUnsafe: 0 });
    assert.equal(plotFail.unsafeRefs.length, 1);
    assert.ok(plotFail.errors.some((err) => err.rule === 'mechane/no-unsafe-import'));

    const plotPass = checkElementsPaths(['deprecated-charts-plot.tsx'], { cwd: directory, maxUnsafe: 1 });
    assert.equal(plotPass.unsafeRefs.length, 1);
    assert.equal(plotPass.errors.length, 0);

    // 3. Zero false positives on foreign objects/arrays without elements provenance
    const foreignReport = checkElementsPaths(['foreign-no-elements.ts'], { cwd: directory });
    assert.equal(
      foreignReport.errors.length,
      0,
      `Expected zero errors on non-elements file, got: ${JSON.stringify(foreignReport.errors)}`,
    );

    const mixedReport = checkElementsPaths(['mixed-elements-foreign.tsx'], { cwd: directory });
    assert.equal(
      mixedReport.errors.length,
      0,
      `Expected zero errors on foreign expressions alongside elements imports, got: ${JSON.stringify(mixedReport.errors)}`,
    );
  });
});

await describe('0.130.0 verify runtime & interaction verifiers', async () => {
  await test('verifyNavigationNoFlash allows retained/ready aria-busy refreshes and rejects cold read state', () => {
    const retainedInline = el('div', {}, [
      el('div', { 'data-mechane-read-state': 'retained', 'aria-busy': 'true' }, [
        el('table', { 'data-mechane-table': '' }, []),
      ]),
    ]);

    assert.equal(verifyNavigationNoFlash(asHtmlElement(retainedInline)).isPassed, true);

    const retainedAsyncRegion = el('div', {}, [
      el('div', { 'data-mechane-read-state': 'retained', 'data-mechane-resource-key': 'runs' }, [
        el('div', { 'aria-busy': 'true' }, [el('p', {}, [], 'Retained run rows')]),
      ]),
    ]);

    assert.equal(verifyNavigationNoFlash(asHtmlElement(retainedAsyncRegion)).isPassed, true);

    const readyBusy = el('div', {}, [
      el('div', { 'data-mechane-read-state': 'ready', 'aria-busy': 'true' }, [el('p', {}, [], 'Warm content')]),
    ]);

    assert.equal(verifyNavigationNoFlash(asHtmlElement(readyBusy)).isPassed, true);

    const coldRegion = el('div', {}, [
      el('div', { 'data-mechane-read-state': 'cold' }, [
        el('div', { 'aria-busy': 'true' }, [el('div', { 'aria-hidden': 'true' }, [], 'placeholder')]),
      ]),
    ]);

    const coldReport = verifyNavigationNoFlash(asHtmlElement(coldRegion));

    assert.equal(coldReport.isPassed, false);
    assert.equal(coldReport.violations.length, 1);
    assert.equal(coldReport.violations[0]?.code, 'navigation-flash');
    assert.match(coldReport.violations[0]?.message ?? '', /data-mechane-read-state="cold"/);

    // Passing a cold read boundary directly as `root` must also be caught.
    const coldRootDirect = el('div', { 'data-mechane-read-state': 'cold' }, [el('div', { 'aria-busy': 'true' }, [])]);
    const coldRootReport = verifyNavigationNoFlash(asHtmlElement(coldRootDirect));

    assert.equal(coldRootReport.isPassed, false);
    assert.equal(coldRootReport.violations.length, 1);
    assert.equal(coldRootReport.violations[0]?.code, 'navigation-flash');
    assert.match(coldRootReport.violations[0]?.message ?? '', /data-mechane-read-state="cold"/);

    // Passing a placeholder directly as `root` must also be caught.
    const placeholderRootDirect = el('div', { 'data-mechane-placeholder': '' }, []);
    assert.equal(verifyNavigationNoFlash(asHtmlElement(placeholderRootDirect)).isPassed, false);
  });

  await test('verifyMechaneRoutes fails on empty DOM render and inert tabs, and supports stateful session + coverage', async () => {
    // 1. Empty DOM must fail
    const emptyReport = await verifyMechaneRoutes({
      routes: [{ path: '/empty' }],
      renderRoute: async () => ({ container: asHtmlElement(el('div', {}, [])), unmount: () => undefined }),
    });

    assert.equal(emptyReport.isPassed, false);
    assert.ok(
      emptyReport.results[0]?.report.violations.some((violation) => violation.code === 'empty-route-render'),
      `Expected empty-route-render violation, got: ${JSON.stringify(emptyReport.results[0]?.report.violations)}`,
    );

    // 2. Inert tab (does not change aria-selected) must fail
    const inertTabReport = await verifyMechaneRoutes({
      routes: [{ path: '/inert' }],
      renderRoute: async () => {
        const tab1 = el('button', { 'role': 'tab', 'aria-selected': 'true' }, [], 'Overview');
        const inertTab2 = el('button', { 'role': 'tab', 'aria-selected': 'false' }, [], 'Logs');
        const container = el('div', {}, [
          el('main', { 'data-mechane-page': 'workspace', 'data-page-viewport': '' }, [
            el('div', { 'data-mechane-tab-bar': 'top' }, [el('div', { role: 'tablist' }, [tab1, inertTab2])]),
            el('div', { role: 'tabpanel' }, [el('p', {}, [], 'Overview body')]),
          ]),
        ]);

        return { container: asHtmlElement(container), unmount: () => undefined };
      },
    });

    assert.equal(inertTabReport.isPassed, false);
    assert.ok(
      inertTabReport.results[0]?.tabs[0]?.report.violations.some((violation) => violation.code === 'inert-tab'),
      `Expected inert-tab violation, got: ${JSON.stringify(inertTabReport.results[0]?.tabs)}`,
    );

    // 3. Stateful session adapter with Back navigation and coverage reporting
    const history: string[] = [];
    let backCalls = 0;

    function renderStatefulRoute(path: string, isWarmRevisit: boolean): HTMLElement {
      const panel1 = el('div', { id: 'panel-a', role: 'tabpanel' }, [el('p', {}, [], `Route ${path} primary`)]);
      const panel2 = el('div', { id: 'panel-b', role: 'tabpanel', hidden: '' }, [
        el('p', {}, [], `Route ${path} secondary`),
      ]);
      const tab1 = el('button', { 'role': 'tab', 'aria-selected': 'true', 'aria-controls': 'panel-a' }, [], 'Summary');
      const tab2 = el(
        'button',
        { 'role': 'tab', 'aria-selected': 'false', 'aria-controls': 'panel-b' },
        [],
        'Activity',
        () => {
          tab1.setAttribute('aria-selected', 'false');
          tab2.setAttribute('aria-selected', 'true');
          panel1.setAttribute('hidden', '');
          panel2.removeAttribute('hidden');
        },
      );
      const disabledTab = el(
        'button',
        { 'role': 'tab', 'aria-selected': 'false', 'aria-disabled': 'true' },
        [],
        'Locked',
      );

      return asHtmlElement(
        el('div', {}, [
          el('main', { 'data-mechane-page': 'workspace', 'data-page-viewport': '' }, [
            el('div', { 'data-mechane-tab-bar': 'top' }, [el('div', { role: 'tablist' }, [tab1, tab2, disabledTab])]),
            el(
              'div',
              {
                'data-mechane-read-state': isWarmRevisit ? 'retained' : 'ready',
                ...(isWarmRevisit && { 'aria-busy': 'true' }),
              },
              [panel1, panel2],
            ),
          ]),
        ]),
      );
    }

    const visited = new Set<string>();
    const sessionReport = await verifyMechaneRoutes({
      routes: [
        { path: '/runs', label: 'Runs' },
        { path: '/runs/42', label: 'Run 42' },
      ],
      checkNavigationNoFlash: true,
      session: {
        navigate: (path) => {
          const isWarm = visited.has(path);
          visited.add(path);
          history.push(path);

          return renderStatefulRoute(path, isWarm);
        },
        back: () => {
          backCalls += 1;
          history.pop();
          const prev = history.at(-1) ?? '/runs';

          return renderStatefulRoute(prev, true);
        },
      },
    });

    assert.equal(sessionReport.isPassed, true);
    assert.equal(backCalls, 1);
    assert.equal(sessionReport.coverage.routesChecked, 2);
    assert.equal(sessionReport.coverage.tabsChecked, 4);
    assert.equal(sessionReport.coverage.revisitsChecked, 2);
    assert.ok(sessionReport.coverage.warnings.some((warning) => warning.includes('disabled tab')));

    // 4. Empty <div data-mechane-page=""></div> MUST fail empty-route-render
    const emptyPageMarkerReport = await verifyMechaneRoutes({
      routes: [{ path: '/empty-page-marker' }],
      renderRoute: async () => ({
        container: asHtmlElement(el('div', {}, [el('div', { 'data-mechane-page': '' }, [])])),
        unmount: () => undefined,
      }),
    });

    assert.equal(emptyPageMarkerReport.isPassed, false);
    assert.ok(
      emptyPageMarkerReport.results[0]?.report.violations.some((violation) => violation.code === 'empty-route-render'),
      `Expected empty-route-render on empty [data-mechane-page], got: ${JSON.stringify(emptyPageMarkerReport.results[0]?.report.violations)}`,
    );

    // 5. Empty unhidden [role="tabpanel"] after clicking a tab MUST fail
    const emptyTabPanelReport = await verifyMechaneRoutes({
      routes: [{ path: '/empty-tab-panel' }],
      renderRoute: async () => {
        const panel1 = el('div', { id: 'p-1', role: 'tabpanel' }, [el('p', {}, [], 'Overview content')]);
        const emptyPanel2 = el('div', { id: 'p-2', role: 'tabpanel', hidden: '' }, []);
        const tab1 = el('button', { 'role': 'tab', 'aria-selected': 'true', 'aria-controls': 'p-1' }, [], 'Overview');
        const tab2 = el(
          'button',
          { 'role': 'tab', 'aria-selected': 'false', 'aria-controls': 'p-2' },
          [],
          'Details',
          () => {
            tab1.setAttribute('aria-selected', 'false');
            tab2.setAttribute('aria-selected', 'true');
            panel1.setAttribute('hidden', '');
            emptyPanel2.removeAttribute('hidden');
          },
        );

        return {
          container: asHtmlElement(
            el('div', {}, [
              el('main', { 'data-mechane-page': 'workspace', 'data-page-viewport': '' }, [
                el('div', { 'data-mechane-tab-bar': 'top' }, [el('div', { role: 'tablist' }, [tab1, tab2])]),
                panel1,
                emptyPanel2,
              ]),
            ]),
          ),
          unmount: () => undefined,
        };
      },
    });

    assert.equal(emptyTabPanelReport.isPassed, false);
    assert.ok(
      emptyTabPanelReport.results[0]?.tabs[0]?.report.violations.some(
        (violation) => violation.code === 'empty-route-render',
      ),
      `Expected empty-route-render on empty active tabpanel, got: ${JSON.stringify(emptyTabPanelReport.results[0]?.tabs)}`,
    );
  });

  await test('verifyMutationLock passes on locked trigger and fails on unlocked or double-firing trigger', async () => {
    // Passing button: locks with aria-disabled="true" and ignores second click while pending
    let resolveGood!: () => void;
    const goodPromise = new Promise<void>((res) => {
      resolveGood = res;
    });
    let goodRuns = 0;
    let goodPending = false;
    const goodButton = {
      getAttribute: (name: string) => (name === 'aria-disabled' && goodPending ? 'true' : null),
      click: () => {
        if (goodPending) {
          return;
        }

        goodPending = true;
        goodRuns += 1;
        void goodPromise.then(() => {
          goodPending = false;
        });
      },
    };

    const passResult = await verifyMutationLock(goodButton, {
      resolve: resolveGood,
      promise: goodPromise,
      getInvocationCount: () => goodRuns,
    });

    assert.equal(passResult.isPassed, true);
    assert.equal(passResult.invocations, 1);
    assert.equal(passResult.wasDisabledWhilePending, true);

    // Failing button: never disables and fires twice on double click
    let resolveBad!: () => void;
    const badPromise = new Promise<void>((res) => {
      resolveBad = res;
    });
    let badRuns = 0;
    const badButton = {
      getAttribute: () => null,
      click: () => {
        badRuns += 1;
      },
    };

    await assert.rejects(
      async () =>
        verifyMutationLock(badButton, { resolve: resolveBad, promise: badPromise, getInvocationCount: () => badRuns }),
      /verifyMutationLock failed/,
    );

    // Broken handler that only locks in a microtask MUST fail because both clicks fire synchronously in the same turn
    let resolveMicrotask!: () => void;
    const microtaskPromise = new Promise<void>((res) => {
      resolveMicrotask = res;
    });
    let microtaskRuns = 0;
    let microtaskLocked = false;
    const microtaskOnlyLockButton = {
      getAttribute: (name: string) => (name === 'aria-disabled' && microtaskLocked ? 'true' : null),
      click: () => {
        if (microtaskLocked) {
          return;
        }

        microtaskRuns += 1;
        queueMicrotask(() => {
          microtaskLocked = true;
        });
        void microtaskPromise.then(() => {
          microtaskLocked = false;
        });
      },
    };

    await assert.rejects(
      async () =>
        verifyMutationLock(microtaskOnlyLockButton, {
          resolve: resolveMicrotask,
          promise: microtaskPromise,
          getInvocationCount: () => microtaskRuns,
        }),
      /ran 2 time\(s\)/,
    );
  });

  await test('verifyDraftRetention passes when value and focus survive refresh and fails when either is lost', async () => {
    const fakeDoc: { activeElement: unknown } = { activeElement: null };
    const goodInput = {
      value: '',
      ownerDocument: fakeDoc,
      focus() {
        fakeDoc.activeElement = goodInput;
      },
    };

    const retained = await verifyDraftRetention(
      goodInput,
      async () => {
        await Promise.resolve();
      },
      { draftValue: 'filter: latency > 100ms' },
    );

    assert.equal(retained.isPassed, true);
    assert.equal(retained.retainedValue, 'filter: latency > 100ms');
    assert.equal(retained.retainedFocus, true);

    // Failing case 1: refresh resets value
    const resettingInput = {
      value: '',
      ownerDocument: fakeDoc,
      focus() {
        fakeDoc.activeElement = resettingInput;
      },
    };

    await assert.rejects(
      async () =>
        verifyDraftRetention(resettingInput, () => {
          resettingInput.value = '';
        }),
      /lost its draft value/,
    );

    // Failing case 2: refresh blurs / remounts input
    const blurringInput = {
      value: '',
      ownerDocument: fakeDoc,
      focus() {
        fakeDoc.activeElement = blurringInput;
      },
    };

    await assert.rejects(
      async () =>
        verifyDraftRetention(blurringInput, () => {
          fakeDoc.activeElement = null;
        }),
      /lost focus/,
    );
  });
});

await describe('0.130.0 canonical 1-path catalog', async () => {
  const sampleCatalog: Catalog = {
    package: '@mechane-ai/elements',
    version: '0.130.0',
    recipes: [
      {
        slug: 'searchable-collection',
        title: 'Searchable Collection',
        description: 'Build a searchable collection with filters and freshness. The route owns query state.',
        path: 'recipes/searchable-collection.tsx',
        story: 'recipes-searchable-collection--example',
        imports: ["import { CollectionPage } from '@mechane-ai/elements/collections';"],
      },
      {
        slug: 'workspace-files',
        title: 'Workspace Files',
        description: 'Browse, search and filter workspace files in a CollectionPage.',
        path: 'recipes/workspace-files.tsx',
        story: 'recipes-workspace-files--example',
        imports: ["import { CollectionPage } from '@mechane-ai/elements/collections';"],
      },
      {
        slug: 'unsafe-legacy-table',
        title: 'Legacy Searchable Collection',
        description: 'Unsafe legacy searchable collection using UnsafeDataTable.',
        path: 'recipes/nonexistent.tsx',
        story: 'recipes-unsafe--example',
        imports: ["import { UnsafeDataTable } from '@mechane-ai/elements/unsafe';"],
      },
    ],
    entries: {
      '@mechane-ai/elements/collections': {
        CollectionPage: { kind: 'value', declaration: 'dist/collections.d.ts' },
        CollectionPageProps: { kind: 'type', declaration: 'dist/collections.d.ts' },
      },
      '@mechane-ai/elements/unsafe': { UnsafeCollectionTable: { kind: 'value', declaration: 'dist/unsafe.d.ts' } },
      '@mechane-ai/elements/charts/plot': { Plot: { kind: 'value', declaration: 'dist/charts/plot.d.ts' } },
    },
  };

  await test('returns 1 canonical safest composition with enriched metadata by default and alternatives with --all', () => {
    const defaultResult = lookup(sampleCatalog, 'collection');

    assert.equal(defaultResult.recipes.length, 1);
    assert.equal(defaultResult.recommended?.slug, 'searchable-collection');
    assert.equal(defaultResult.recipes[0]?.safetyTier, 'safe');
    assert.equal(defaultResult.recipes[0]?.ownerHost, 'CollectionPage');
    assert.equal(defaultResult.recipes[0]?.preferredImport, '@mechane-ai/elements/collections');
    assert.equal(defaultResult.recipes[0]?.canonicalRecipe, 'searchable-collection');
    assert.ok((defaultResult.recipes[0]?.task.length ?? 0) > 0);
    assert.equal(defaultResult.alternativesAvailable, 2);

    assert.equal(defaultResult.exports?.length, 1);
    assert.equal(defaultResult.exports?.[0]?.name, 'CollectionPage');
    assert.equal(defaultResult.exports?.[0]?.safetyTier, 'safe');
    assert.equal(defaultResult.exports?.[0]?.ownerHost, 'CollectionPage');
    assert.equal(defaultResult.exports?.[0]?.preferredImport, '@mechane-ai/elements/collections');
    assert.equal(defaultResult.exports?.[0]?.canonicalRecipe, 'searchable-collection');

    const allResult = lookup(sampleCatalog, 'collection', { all: true });

    assert.equal(allResult.recipes.length, 3);
    assert.equal(allResult.recipes.at(-1)?.safetyTier, 'unsafe');
    assert.equal(allResult.exports?.length, 3);
    assert.ok(
      allResult.exports?.some((entry) => entry.name === 'UnsafeCollectionTable' && entry.safetyTier === 'unsafe'),
    );

    // CLI --all flag integration check
    const cli = spawnSync(
      'node',
      [
        '--input-type=module',
        '-e',
        `import { runCatalog } from ${JSON.stringify(SOURCE_CATALOG_URL)}; runCatalog(${JSON.stringify(sampleCatalog)});`,
        '--',
        '--all',
        'collection',
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );

    assert.equal(cli.status, EXIT_SUCCESS, cli.stderr);
    const parsed = JSON.parse(cli.stdout) as { readonly recipes: ReadonlyArray<{ readonly slug: string }> };

    assert.equal(parsed.recipes.length, 3);

    // Deprecated @mechane-ai/elements/charts/plot is classified as unsafe identically to /unsafe/plot
    const plotAll = lookup(sampleCatalog, 'plot', { all: true });
    const plotExport = plotAll.exports?.find((entry) => entry.specifier === '@mechane-ai/elements/charts/plot');

    assert.equal(plotExport?.safetyTier, 'unsafe');
    assert.equal(plotExport?.ownerHost, 'UnsafeEscapeHatch');
    assert.equal(lookup(sampleCatalog, 'plot').exports?.length ?? 0, 0);
  });
});
