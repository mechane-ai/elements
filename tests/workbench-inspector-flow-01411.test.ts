import { describe, expect, it } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { collectionSurface, detailItems, detailsSurface, tableColumns } from '../packages/collections/src/index.ts';
import { readingSurface, WorkbenchPage, workbenchSurface } from '../packages/layout/src/index.ts';

describe('WorkbenchInspector stacked flow (0.141.1)', () => {
  it('uses stacked non-shrinking flow when inspector pairs a collection surface with properties', () => {
    const primary = readingSurface<void>({ title: 'Stage', sections: [{ body: 'Main pane' }] });
    const table = collectionSurface<{ readonly id: string; readonly name: string }, void>({
      caption: 'Rows',
      read: () => ({ status: 'ready', data: [{ id: '1', name: 'Seat 0' }] }),
      columns: [tableColumns.primary({ id: 'name', label: 'Seat', text: (row) => row.name })],
      getRowId: (row) => row.id,
      rowAction: { kind: 'static', reason: 'Read-only' },
    });
    const properties = detailsSurface<void>({ fields: () => [detailItems.text('Match', 'match_01')] });
    const wb = workbenchSurface<void>({
      surface: primary,
      inspector: {
        label: 'Telemetry',
        open: true,
        hideToggle: true,
        onOpenChange: () => undefined,
        body: { kind: 'single', properties, surface: table },
      },
    });
    const html = renderToStaticMarkup(WorkbenchPage({ title: 'Match', body: { kind: 'single', surface: wb } }));
    expect(html).toContain('data-mechane-inspector-flow="stacked"');
  });

  it('keeps fill flow when inspector renders a sole surface without supplementary bands', () => {
    const primary = readingSurface<void>({ title: 'Stage', sections: [{ body: 'Main pane' }] });
    const inspector = readingSurface<void>({ title: 'Feed', sections: [{ body: 'Live items' }] });
    const wb = workbenchSurface<void>({
      surface: primary,
      inspector: {
        label: 'Feed',
        open: true,
        hideToggle: true,
        onOpenChange: () => undefined,
        body: { kind: 'single', surface: inspector },
      },
    });
    const html = renderToStaticMarkup(WorkbenchPage({ title: 'Match', body: { kind: 'single', surface: wb } }));
    expect(html).toContain('data-mechane-inspector-flow="fill"');
  });
});
