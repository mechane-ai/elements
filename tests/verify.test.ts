import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  assertNoNavigationFlash,
  formatVerifyReport,
  verifyMechaneDocument,
  verifyNavigationNoFlash,
} from '../packages/verify/src/index.ts';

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
});
