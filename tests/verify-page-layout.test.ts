import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  collectionSurface,
  detailItems,
  detailsSurface,
  metricsSurface,
  tableColumns,
} from '../packages/collections/src/index.ts';
import { FormField, formSurface } from '../packages/forms/src/index.ts';
import { FocusPage, WorkbenchPage, workbenchSurface, WorkspacePage } from '../packages/layout/src/index.ts';
import { verifyMechaneDocument, verifyMechanePage } from '../packages/verify/src/index.ts';
import { dom } from './support/dom.ts';

const table = collectionSurface<{ id: string }>({
  caption: 'Runs',
  data: [{ id: 'A' }],
  columns: [tableColumns.primary({ id: 'id', label: 'Run', text: (row) => row.id })],
  getRowId: (row) => row.id,
  rowAction: { kind: 'static', reason: 'Read-only report' },
});
const properties = detailsSurface({ fields: [detailItems.text('Run', 'A')] });

await test('FocusPage owns its title while unrelated headings remain invalid', (context) => {
  dom(context);
  const form = formSurface({
    initialValue: { name: '' },
    submitLabel: 'Continue',
    onSubmit: async () => ({ status: 'ok' }),
    children: createElement(FormField.Text, { name: 'name', label: 'Name' }),
  });
  document.body.innerHTML = renderToStaticMarkup(
    createElement(FocusPage, { title: 'Continue', body: { kind: 'single', surface: form } }),
  );
  const check = () => verifyMechaneDocument(document).violations;
  assert.deepEqual(check(), []);
  document.querySelector('main')!.insertAdjacentHTML('beforeend', '<h1>Unexpected heading</h1>');
  assert.equal(check()[0]?.code, 'unowned-page-content');
});

await test('a properties rail has a separate block budget from the main view', (context) => {
  const { render, container } = dom(context);
  const summary = metricsSurface({ items: [{ label: 'Runs', value: 1 }] });
  render(
    createElement(WorkspacePage, { title: 'Report', body: { kind: 'single', summary, surface: table, properties } }),
  );
  assert.deepEqual(verifyMechaneDocument(container).violations, []);
  assert.equal(verifyMechaneDocument(container, { maxBlocks: 1 }).violations[0]?.code, 'too-many-blocks');
});

await test('a full-bleed table aligns to its workbench pane while the inspector is open', async (context) => {
  const { render, get } = dom(context);
  const surface = workbenchSurface({
    surface: table,
    inspector: { label: 'Inspection', defaultOpen: true, body: { kind: 'single', surface: table, properties } },
  });
  render(createElement(WorkbenchPage, { title: 'Runs', body: { kind: 'single', surface } }));
  const pane = get('[data-mechane-surface-owner="workbench"]');
  const rowArea = get('[data-mechane-surface-owner="workbench"] [data-mechane-bleed="full"]');
  window.HTMLElement.prototype.getBoundingClientRect = function () {
    if (pane.contains(this)) return new DOMRect(0, 0, 700, 120);
    if (this.closest('[data-mechane-inspector]')) return new DOMRect(700, 0, 300, 120);
    return new DOMRect(0, 0, 1000, 48);
  };
  const check = async () => (await verifyMechanePage({ evaluate: async (fn, arg) => fn(arg) })).violations;
  assert.deepEqual(await check(), []);
  rowArea.getBoundingClientRect = () => new DOMRect(12, 0, 688, 120);
  assert.equal((await check())[0]?.code, 'full-bleed-alignment');
});
