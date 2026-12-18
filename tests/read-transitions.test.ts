import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement as h } from 'react';
import { AsyncRegion } from '../packages/feedback/src/async-region.tsx';
import { dom } from './support/dom.ts';

test('fast reads skip reveal and a background check keeps the focused control in place', (context) => {
  const { render, get, container } = dom(context);
  let reveals = 0;
  container.ownerDocument.defaultView!.Element.prototype.getAnimations = () => {
    reveals++;
    return [];
  };
  const shared = { label: 'Entries', placeholder: 'Waiting', resourceKey: 'entries' };
  const ready = (isRefreshing = false) =>
    h(AsyncRegion, { ...shared, state: 'ready', isRefreshing, children: h('button', null, 'Edit') });

  render(h(AsyncRegion, { ...shared, state: 'pending' }));
  assert.ok(get('[aria-busy] [inert]'));
  assert.equal(container.querySelector('[role=status]'), null);
  render(ready());
  const button = get('button');
  button.focus();
  render(ready(true));
  assert.equal(get('[aria-busy] button'), button);
  assert.equal(container.querySelector('[data-mechane-freshness]'), null);
  render(ready());
  assert.equal(container.ownerDocument.activeElement, button);
  assert.equal(reveals, 0);

  render(h(AsyncRegion, { ...shared, state: 'pending', placeholderDelayMs: 0 }));
  assert.equal(get('[role=status]').textContent, 'Entries');
  render(h(AsyncRegion, { ...shared, state: 'ready', placeholderDelayMs: 0, children: 'Ready' }));
  assert.equal(reveals, 1);
});

test('a cold page names its heading and reserves facts and tab controls without exposing data', async (context) => {
  const { WorkspacePage } = await import('../packages/layout/src/index.ts');
  const { collectionSurface, tableColumns } = await import('../packages/collections/src/index.ts');
  const { container, render, get } = dom(context);
  const body = {
    kind: 'route-tabs',
    label: 'Views',
    selectedId: 'records',
    tabs: [
      { id: 'overview', label: 'Overview', href: '/' },
      { id: 'records', label: 'Records', href: '/records' },
    ],
    body: {
      kind: 'single',
      facts: [
        { label: 'Owner', value: 'Private owner' },
        { label: 'Code', value: (name: string) => name.toUpperCase() },
      ],
      surface: collectionSurface<{ id: string }, string>({
        data: (id) => [{ id }],
        columns: [tableColumns.primary({ id: 'id', label: 'Record', text: (row) => row.id })],
        getRowId: (row) => row.id,
        rowAction: { kind: 'navigation', href: (row) => '/records/' + row.id },
        query: {
          mode: 'controlled',
          search: { value: 'Private query', onChange: () => {} },
          filters: { reason: 'Only search is supported' },
        },
      }),
    },
  } as const;
  const title = (name: string) => name;
  const resourceKey = 'workspace';
  render(h(WorkspacePage<string>, { title, body, read: { status: 'pending', resourceKey } }));
  const name = get('h1 [data-mechane-sr-only]');
  assert.equal(name.textContent, 'Page loading');
  assert.equal(name.closest('[aria-hidden=true], [inert]'), null);
  assert.equal(container.querySelector('[role=status], [aria-live]'), null);
  assert.equal(get('[inert] [data-mechane-identity-band]').textContent, '');
  assert.ok(get('[data-mechane-tab-bar] [inert]'));
  assert.equal(container.querySelector('[data-mechane-tab-bar] input'), null);
  render(h(WorkspacePage<string>, { title, body, read: { status: 'ready', resourceKey, data: 'Activity' } }));
  assert.equal(get('h1').textContent, 'Activity');
  assert.match(get('[data-mechane-identity-band]').textContent, /Private owner/);
  assert.equal(get('[data-mechane-tab-bar] input').getAttribute('value'), 'Private query');
});

test('a table refresh keeps the restored row at the position the reader scrolled to', async (context) => {
  const { DataTable, tableColumns } = await import('../packages/collections/src/index.ts');
  const { render, get } = dom(context);
  const rows = Array.from({ length: 20 }, (_, index) => ({ id: String(index) }));
  const show = (items: typeof rows) =>
    render(
      h(DataTable<{ id: string }>, {
        caption: 'Records',
        query: { mode: 'static', reason: 'All records are visible' },
        columns: [tableColumns.primary<{ id: string }>({ id: 'id', label: 'Record', text: (row) => row.id })],
        rows: items,
        getRowId: (row) => row.id,
        rowAction: { kind: 'navigation', href: (row) => '/record/' + row.id },
        empty: 'No records',
        focusRowId: '2',
        window: { height: 240 },
      }),
    );

  show(rows);
  const viewport = get('[role=region]');
  const action = get('a[href="/record/2"]');
  const row = action.closest('tr')!;
  Object.defineProperty(viewport, 'clientHeight', { value: 240 });
  viewport.getBoundingClientRect = () => new DOMRect(0, 60, 300, 240);
  row.getBoundingClientRect = () =>
    new DOMRect(0, 100 + (Number(row.getAttribute('aria-rowindex')) - 2) * 48 - viewport.scrollTop, 300, 48);
  await new Promise(requestAnimationFrame);
  assert.equal(document.activeElement, action);

  viewport.scrollTop = 30;
  const top = row.getBoundingClientRect().top;
  show([...rows.map(({ id }) => ({ id: 'new' + id })), ...rows]);
  assert.equal(row.getBoundingClientRect().top, top);
  assert.equal(document.activeElement, action);
});
