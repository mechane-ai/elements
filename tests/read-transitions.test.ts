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

test('a pending data-dependent page heading has a name without an extra loading announcement', async (context) => {
  const { WorkspacePage, readingSurface } = await import('../packages/layout/src/index.ts');
  const { container, render, get } = dom(context);
  const body = { kind: 'single', surface: readingSurface<string>({ sections: [] }) } as const;
  const title = (name: string) => name;
  const resourceKey = 'workspace';
  render(h(WorkspacePage<string>, { title, body, read: { status: 'pending', resourceKey } }));
  const name = get('h1 [data-mechane-sr-only]');
  assert.equal(name.textContent, 'Page loading');
  assert.equal(name.closest('[aria-hidden=true], [inert]'), null);
  assert.equal(container.querySelector('[role=status], [aria-live]'), null);
  render(h(WorkspacePage<string>, { title, body, read: { status: 'ready', resourceKey, data: 'Activity' } }));
  assert.equal(get('h1').textContent, 'Activity');
});
