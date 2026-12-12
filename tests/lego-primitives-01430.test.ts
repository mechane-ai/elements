import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { createElement, isValidElement } from 'react';
import type { MouseEvent, ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BarChart } from '../packages/charts/src/cartesian/index.ts';
import { chartSurface } from '../packages/charts/src/index.ts';
import { axisTicks } from '../packages/charts/src/plot/plot-layout.ts';
import { linearTicks } from '../packages/charts/src/plot/ticks.ts';
import { resolveTableColumn } from '../packages/collections/src/data-table-layout.tsx';
import {
  CollectionSection,
  DataTable,
  DataTablePlaceholder,
  collectionSurface,
  defineTableSection,
  tableColumns,
  tableSectionsSurface,
} from '../packages/collections/src/index.ts';
import type {
  CollectionEndProps,
  CollectionSectionProps,
  CollectionSurfaceSpec,
  DataTableColumn,
  DataTableProps,
  LinkColumnSpec,
  TableSectionSpec,
} from '../packages/collections/src/index.ts';
import type { ReadState } from '../packages/feedback/src/index.ts';
import { Form, FormDialog, formSurface } from '../packages/forms/src/index.ts';
import type {
  FormDialogProps,
  FormLifecycleState,
  FormProps,
  FormSubmitResult,
  FormSurfaceProps,
} from '../packages/forms/src/index.ts';
import { resolveSurfaceRecord } from '../packages/foundations/src/surface-descriptor.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

type IssueRow = {
  readonly id: string;
  readonly title: string;
  readonly href: string | null;
  readonly external: boolean;
};

type DraftValues = { readonly title: string };

const SURFACE_HOST = { surfaceId: 'test-surface', owner: 'page' as const, isTabSoleSurface: false };

async function okSubmit(): Promise<FormSubmitResult<DraftValues>> {
  return { status: 'ok' };
}

// ---------------------------------------------------------------------------
// Compile-time type assertions
// ---------------------------------------------------------------------------

// 1. CollectionEndProps discriminated union
const validLoadMoreReady: CollectionEndProps = { status: 'ready', onLoadMore: () => undefined };
const validLoadMoreError: CollectionEndProps = {
  status: 'error',
  onLoadMore: () => undefined,
  message: 'Could not load more issues.',
};
const validLoadMoreLoading: CollectionEndProps = { status: 'loading' };
const validLoadMoreComplete: CollectionEndProps = { status: 'complete', message: 'All caught up' };

// @ts-expect-error status: 'ready' requires onLoadMore
const invalidReadyMissingCallback: CollectionEndProps = { status: 'ready' };

// @ts-expect-error status: 'error' requires onLoadMore
const invalidErrorMissingCallback: CollectionEndProps = { status: 'error', message: 'Failed' };

// @ts-expect-error status: 'loading' forbids onLoadMore
const invalidLoadingWithCallback: CollectionEndProps = { status: 'loading', onLoadMore: () => undefined };

// @ts-expect-error status: 'complete' forbids onLoadMore
const invalidCompleteWithCallback: CollectionEndProps = { status: 'complete', onLoadMore: () => undefined };

// @ts-expect-error local queries forbid loadMore
const localSectionForbidsLoadMore: CollectionSectionProps<IssueRow> = {
  caption: 'Issues',
  columns: [tableColumns.primary<IssueRow>({ id: 'title', label: 'Issue', text: (row) => row.title })],
  getRowId: (row) => row.id,
  rowAction: { kind: 'static', reason: 'Read-only preview' },
  read: { status: 'ready', data: [] },
  empty: 'No issues',
  query: { mode: 'local', search: { reason: 'No search' }, filters: { reason: 'No filters' } },
  loadMore: validLoadMoreReady,
};

const controlledDataTableWithLoadMore: DataTableProps<IssueRow> = {
  caption: 'Issues',
  columns: [tableColumns.primary<IssueRow>({ id: 'title', label: 'Issue', text: (row) => row.title })],
  rows: [],
  empty: 'No issues',
  getRowId: (row) => row.id,
  rowAction: { kind: 'static', reason: 'Static rows' },
  query: { mode: 'static', reason: 'Static test table' },
  loadMore: validLoadMoreError,
};

const collectionSurfaceWithLoadMoreSelector: CollectionSurfaceSpec<
  IssueRow,
  { readonly rows: readonly IssueRow[]; readonly end: CollectionEndProps }
> = {
  data: (page) => page.rows,
  columns: [tableColumns.primary<IssueRow>({ id: 'title', label: 'Issue', text: (row) => row.title })],
  getRowId: (row) => row.id,
  rowAction: { kind: 'static', reason: 'Static rows' },
  loadMore: (page) => page.end,
};

// 2. TableSectionSpec data XOR read exclusivity
const validSectionWithData: TableSectionSpec<IssueRow> = {
  id: 'with-data',
  title: 'With data',
  data: [],
  columns: [tableColumns.primary<IssueRow>({ id: 'title', label: 'Issue', text: (row) => row.title })],
  getRowId: (row) => row.id,
  rowAction: { kind: 'static', reason: 'Static section' },
};

const validSectionWithRead: TableSectionSpec<IssueRow> = {
  id: 'with-read',
  title: 'With read',
  read: { status: 'pending' },
  columns: [tableColumns.primary<IssueRow>({ id: 'title', label: 'Issue', text: (row) => row.title })],
  getRowId: (row) => row.id,
  rowAction: { kind: 'static', reason: 'Read section' },
};

// @ts-expect-error TableSectionSpec forbids providing both data and read
const invalidSectionBothDataAndRead: TableSectionSpec<IssueRow> = {
  id: 'both',
  title: 'Both',
  data: [],
  read: { status: 'ready', data: [] },
  columns: [tableColumns.primary<IssueRow>({ id: 'title', label: 'Issue', text: (row) => row.title })],
  getRowId: (row) => row.id,
  rowAction: { kind: 'static', reason: 'Invalid' },
};

// @ts-expect-error TableSectionSpec requires either data or read
const invalidSectionNeitherDataNorRead: TableSectionSpec<IssueRow> = {
  id: 'neither',
  title: 'Neither',
  columns: [tableColumns.primary<IssueRow>({ id: 'title', label: 'Issue', text: (row) => row.title })],
  getRowId: (row) => row.id,
  rowAction: { kind: 'static', reason: 'Invalid' },
};

// 3. Form, FormDialog, formSurface onLifecycleChange
const validFormWithLifecycle: FormProps<DraftValues> = {
  initialValue: { title: 'Draft' },
  onSubmit: okSubmit,
  submitLabel: 'Save',
  onLifecycleChange: (_state: FormLifecycleState) => undefined,
  children: null,
};

const validFormDialogWithLifecycle: FormDialogProps<DraftValues> = {
  isOpen: true,
  onOpenChange: () => undefined,
  title: 'Edit draft',
  initialValue: { title: 'Draft' },
  onSubmit: okSubmit,
  submitLabel: 'Save',
  onLifecycleChange: (_state: FormLifecycleState) => undefined,
  children: null,
};

const validFormSurfaceWithLifecycle: FormSurfaceProps<DraftValues> = {
  title: 'Edit draft',
  initialValue: { title: 'Draft' },
  onSubmit: okSubmit,
  submitLabel: 'Save',
  onLifecycleChange: (_state: FormLifecycleState) => undefined,
  children: null,
};

// 4. LinkColumnSpec public export
const validLinkSpec: LinkColumnSpec<IssueRow> = {
  id: 'target',
  label: 'Evidence',
  role: 'primary',
  text: (row) => row.title,
  href: (row) => row.href,
  isExternal: (row) => row.external,
  missingHref: 'text',
  onNavigate: () => undefined,
};

export type LegoPrimitives01430TypeProofs = readonly [
  typeof validLoadMoreReady,
  typeof validLoadMoreError,
  typeof validLoadMoreLoading,
  typeof validLoadMoreComplete,
  typeof invalidReadyMissingCallback,
  typeof invalidErrorMissingCallback,
  typeof invalidLoadingWithCallback,
  typeof invalidCompleteWithCallback,
  typeof localSectionForbidsLoadMore,
  typeof controlledDataTableWithLoadMore,
  typeof collectionSurfaceWithLoadMoreSelector,
  typeof validSectionWithData,
  typeof validSectionWithRead,
  typeof invalidSectionBothDataAndRead,
  typeof invalidSectionNeitherDataNorRead,
  typeof validFormWithLifecycle,
  typeof validFormDialogWithLifecycle,
  typeof validFormSurfaceWithLifecycle,
  typeof validLinkSpec,
];

// ---------------------------------------------------------------------------
// Runtime tests
// ---------------------------------------------------------------------------

await describe('0.143.0 Lego-block primitive upgrades', async () => {
  await test('1. loadMore renders ready, loading, error (with Retry), and silent/custom complete states on DataTable and collectionSurface', () => {
    const rows: readonly IssueRow[] = [{ id: 'iss-1', title: 'Fix pagination', href: '/issues/1', external: false }];
    const columns: readonly DataTableColumn<IssueRow>[] = [
      tableColumns.primary<IssueRow>({ id: 'title', label: 'Issue', text: (row) => row.title }),
    ];

    function renderTableWithLoadMore(
      loadMore: CollectionEndProps,
      resultStatus: 'ready' | 'pending' = 'ready',
    ): string {
      return renderToStaticMarkup(
        createElement(DataTable<IssueRow>, {
          caption: 'Issues',
          columns,
          rows,
          empty: 'No issues',
          getRowId: (row) => row.id,
          rowAction: { kind: 'static', reason: 'Test table' },
          query: { mode: 'static', reason: 'Test table' },
          resultStatus,
          loadMore,
        }),
      );
    }

    const readyHtml = renderTableWithLoadMore({ status: 'ready', onLoadMore: () => undefined });
    assert.match(readyHtml, /data-mechane-collection-end="ready"/);
    assert.match(readyHtml, />Load more<\/span>/);

    const loadingHtml = renderTableWithLoadMore({ status: 'loading' });
    assert.match(loadingHtml, /data-mechane-collection-end="loading"/);
    assert.match(loadingHtml, /role="status"/);
    assert.match(loadingHtml, /Loading…/);
    assert.match(loadingHtml, /Fix pagination/);

    const errorHtml = renderTableWithLoadMore({
      status: 'error',
      onLoadMore: () => undefined,
      message: 'Failed to load next page.',
    });
    assert.match(errorHtml, /data-mechane-collection-end="error"/);
    assert.match(errorHtml, /Failed to load next page\./);
    assert.match(errorHtml, />Retry<\/span>/);

    const completeSilentHtml = renderTableWithLoadMore({ status: 'complete' });
    assert.match(completeSilentHtml, /data-mechane-collection-end="complete"[^>]*><\/div>/);

    const completeMessageHtml = renderTableWithLoadMore({ status: 'complete', message: '1 issue loaded' });
    assert.match(completeMessageHtml, /1 issue loaded/);

    // Wired cleanly through collectionSurface (both direct value and selector)
    const surface = collectionSurface<
      IssueRow,
      { readonly rows: readonly IssueRow[]; readonly end: CollectionEndProps }
    >({
      caption: 'Issues',
      data: (page) => page.rows,
      columns,
      getRowId: (row) => row.id,
      rowAction: { kind: 'static', reason: 'Test surface' },
      loadMore: (page) => page.end,
    });

    const surfaceHtml = renderToStaticMarkup(
      resolveSurfaceRecord(surface).render(
        { rows, end: { status: 'error', onLoadMore: () => undefined, message: 'Cursor expired.' } },
        SURFACE_HOST,
      ),
    );
    assert.match(surfaceHtml, /data-mechane-collection-end="error"/);
    assert.match(surfaceHtml, /Cursor expired\./);
    assert.match(surfaceHtml, />Retry<\/span>/);

    // First-page refresh suspends automatic end-reached in TableRows source
    const rowsSource = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/data-table-rows.tsx'), 'utf8');
    assert.match(rowsSource, /loadMore\.status === 'ready' && resultStatus !== 'pending'/);
  });

  await test('2. tableColumns.link supports per-row isExternal, role primary, missingHref text fallback, and internal onNavigate', () => {
    const navigated: Array<{ readonly id: string; readonly href: string }> = [];

    const primaryLinkColumn = tableColumns.link<IssueRow>({
      id: 'evidence',
      label: 'Evidence',
      role: 'primary',
      text: (row) => row.title,
      href: (row) => row.href,
      isExternal: (row) => row.external,
      missingHref: 'text',
      onNavigate: (row, href) => {
        navigated.push({ id: row.id, href });
      },
    });

    const resolvedPrimary = resolveTableColumn(primaryLinkColumn);
    assert.equal(resolvedPrimary.role, 'primary');

    const rows: readonly IssueRow[] = [
      { id: 'internal', title: 'Internal diagnostic', href: '/diagnostics/1', external: false },
      { id: 'external', title: 'GitHub PR #42', href: 'https://github.com/org/repo/pull/42', external: true },
      { id: 'plain', title: 'Manual observation', href: null, external: false },
      { id: 'empty-href', title: 'Unlinked check', href: '   ', external: false },
      { id: 'no-text', title: '', href: '/ignored', external: false },
    ];

    const html = renderToStaticMarkup(
      createElement(DataTable<IssueRow>, {
        caption: 'Evidence',
        columns: [primaryLinkColumn],
        rows,
        empty: 'No evidence',
        getRowId: (row) => row.id,
        rowAction: { kind: 'static', reason: 'Link column owns navigation' },
        query: { mode: 'static', reason: 'Static evidence list' },
      }),
    );

    // Internal link: anchor without target="_blank"
    assert.match(html, /<a[^>]*href="\/diagnostics\/1"[^>]*>Internal diagnostic<\/a>/);
    assert.doesNotMatch(html, /href="\/diagnostics\/1"[^>]*target="_blank"/);

    // External link: target="_blank" and rel="noreferrer"
    assert.match(
      html,
      /<a[^>]*href="https:\/\/github\.com\/org\/repo\/pull\/42"[^>]*target="_blank"[^>]*rel="noreferrer"[^>]*>GitHub PR #42<\/a>/,
    );

    // missingHref: 'text' preserves plain text label instead of replacing with '—'
    assert.match(html, />Manual observation<\/span>/);
    assert.match(html, />Unlinked check<\/span>/);

    // Empty text still renders fallback dash
    assert.match(html, />—<\/span>/);

    // Default missingHref: 'dash' remains backwards compatible
    const defaultLinkColumn = tableColumns.link<IssueRow>({
      id: 'default-link',
      label: 'Link',
      text: (row) => row.title,
      href: (row) => row.href,
    });
    assert.equal(resolveTableColumn(defaultLinkColumn).role, 'text');
    const defaultPlainHtml = renderToStaticMarkup(
      resolveTableColumn(defaultLinkColumn).cell({ id: 'plain', title: 'Plain', href: null, external: false }),
    );
    assert.match(defaultPlainHtml, />—<\/span>/);
    assert.doesNotMatch(defaultPlainHtml, /Plain/);

    // Verify internal onNavigate prop is wired on internal rows and omitted on external rows
    const internalCell = resolvedPrimary.cell(rows[0]!) as ReactElement<{
      readonly children: ReactElement<{ readonly onNavigate?: () => void }>;
    }>;
    assert.ok(isValidElement(internalCell));
    assert.ok(isValidElement(internalCell.props.children));
    assert.equal(typeof internalCell.props.children.props.onNavigate, 'function');
    internalCell.props.children.props.onNavigate?.();
    assert.deepEqual(navigated, [{ id: 'internal', href: '/diagnostics/1' }]);

    const externalCell = resolvedPrimary.cell(rows[1]!) as ReactElement<{
      readonly children: ReactElement<{ readonly onNavigate?: () => void }>;
    }>;
    assert.equal(externalCell.props.children.props.onNavigate, undefined);

    // Placeholder preserves primary column geometry
    const placeholderHtml = renderToStaticMarkup(
      createElement(DataTablePlaceholder<IssueRow>, { caption: 'Evidence', columns: [primaryLinkColumn], rows: 2 }),
    );
    assert.match(placeholderHtml, /data-mechane-table=""/);

    // Verify StyledRouteLink preserves modifier-click semantics via isCurrentPageClick
    const routeLinkSource = readFileSync(resolve(REPO_ROOT, 'packages/core/src/route-link.tsx'), 'utf8');
    assert.match(routeLinkSource, /isCurrentPageClick\(event\)/);
    void (null as unknown as MouseEvent<HTMLAnchorElement>);
  });

  await test('3. tableSectionsSurface supports independent ReadState per section and only equalizes primary widths when needed', () => {
    const columns: readonly DataTableColumn<IssueRow>[] = [
      tableColumns.primary<IssueRow>({ id: 'title', label: 'Issue', text: (row) => row.title }),
      tableColumns.text<IssueRow>({ id: 'id', label: 'ID', text: (row) => row.id }),
    ];

    const readyRow: IssueRow = { id: 'iss-9', title: 'Retained issue row', href: null, external: false };

    function renderSingleSection(read: ReadState<readonly IssueRow[]>, resourceKey?: string): string {
      const surface = tableSectionsSurface<void>({
        sections: [
          defineTableSection<IssueRow>({
            id: 'recent',
            title: 'Recently closed',
            meta: 'Last 7 days',
            action: { label: 'View all', href: '/work/history' },
            read,
            ...(resourceKey !== undefined && { resourceKey }),
            columns,
            getRowId: (row) => row.id,
            rowAction: { kind: 'static', reason: 'Section read test' },
            density: 'regular',
            hideHeaders: false,
            emptyLabel: 'No recently closed issues.',
          }),
        ],
      });

      return renderToStaticMarkup(resolveSurfaceRecord(surface).render(undefined, SURFACE_HOST));
    }

    // Cold pending: header/meta/action stay mounted; renders placeholder with real density; no empty label
    const pendingHtml = renderSingleSection({ status: 'pending' });
    assert.match(pendingHtml, /<h2[^>]*>Recently closed<\/h2>/);
    assert.match(pendingHtml, /Last 7 days/);
    assert.match(pendingHtml, /<a href="\/work\/history" data-table-section-action="">View all<\/a>/);
    assert.match(pendingHtml, /data-mechane-read-state="cold"/);
    assert.match(pendingHtml, /data-density="regular"/);
    assert.doesNotMatch(pendingHtml, /No recently closed issues\./);

    // Cold failed: header/meta/action stay mounted; inline error + Retry; no empty label
    const failedHtml = renderSingleSection({
      status: 'failed',
      message: 'Backend unavailable',
      onRetry: () => undefined,
    });
    assert.match(failedHtml, /<h2[^>]*>Recently closed<\/h2>/);
    assert.match(failedHtml, /View all/);
    assert.match(failedHtml, /Could not load recently closed/);
    assert.match(failedHtml, /Backend unavailable/);
    assert.match(failedHtml, />Retry<\/span>/);
    assert.doesNotMatch(failedHtml, /No recently closed issues\./);

    // Refreshing with retained rows: rows stay mounted with busy table
    const refreshingHtml = renderSingleSection({ status: 'pending', data: [readyRow] });
    assert.match(refreshingHtml, /Retained issue row/);
    assert.match(refreshingHtml, /aria-busy="true"/);

    // Refresh failed with retained rows: rows stay mounted + inline alert + Retry
    const staleFailedHtml = renderSingleSection({
      status: 'failed',
      message: 'Refresh timed out',
      data: [readyRow],
      onRetry: () => undefined,
    });
    assert.match(staleFailedHtml, /Retained issue row/);
    assert.match(staleFailedHtml, /role="alert"/);
    assert.match(staleFailedHtml, /Refresh timed out/);
    assert.match(staleFailedHtml, />Retry<\/span>/);

    // Forbidden failure discards stale data, keeps Access denied title, and hides Retry
    const forbiddenHtml = renderSingleSection({
      status: 'failed',
      kind: 'forbidden',
      message: 'Access revoked',
      data: [readyRow],
      onRetry: () => undefined,
    });
    assert.doesNotMatch(forbiddenHtml, /Retained issue row/);
    assert.match(forbiddenHtml, /Access denied/);
    assert.doesNotMatch(forbiddenHtml, />Retry<\/span>/);

    // ResourceKey mismatch discards stale data into cold placeholder
    const mismatchHtml = renderSingleSection({ status: 'ready', data: [readyRow], resourceKey: 'team-a' }, 'team-b');
    assert.doesNotMatch(mismatchHtml, /Retained issue row/);
    assert.match(mismatchHtml, /data-mechane-read-state="cold"/);

    // Ready empty renders emptyLabel
    const emptyHtml = renderSingleSection({ status: 'ready', data: [] });
    assert.match(emptyHtml, /No recently closed issues\./);

    // Standalone single section does not force 200px width on primary column
    assert.doesNotMatch(emptyHtml, /width:200px/);
  });

  await test('4. filteredEmptyTitle preserves Clear filters button and CollectionSection placeholder matches table density', () => {
    const columns: readonly DataTableColumn<IssueRow>[] = [
      tableColumns.primary<IssueRow>({ id: 'title', label: 'Issue', text: (row) => row.title }),
    ];

    const surface = collectionSurface<IssueRow, readonly IssueRow[]>({
      caption: 'Issues',
      data: (rows) => rows,
      columns,
      getRowId: (row) => row.id,
      rowAction: { kind: 'static', reason: 'Test surface' },
      query: {
        mode: 'controlled',
        search: { value: 'missing', onChange: () => undefined, label: 'Search issues' },
        filters: { reason: 'Search-only test collection' },
        onClearAll: () => undefined,
      },
      filteredEmptyTitle: 'No issues match your current filters.',
    });

    const filteredHtml = renderToStaticMarkup(resolveSurfaceRecord(surface).render([], SURFACE_HOST));
    assert.match(filteredHtml, /No issues match your current filters\./);
    assert.match(filteredHtml, />Clear filters<\/span>/);

    // Placeholder density matches compact CollectionSection density
    const compactPendingHtml = renderToStaticMarkup(
      createElement(CollectionSection<IssueRow>, {
        caption: 'Issues',
        columns,
        getRowId: (row) => row.id,
        rowAction: { kind: 'static', reason: 'Test section' },
        read: { status: 'pending' },
        empty: 'No issues',
        density: 'compact',
        query: { mode: 'local', search: { reason: 'No search' }, filters: { reason: 'No filters' } },
      }),
    );
    assert.match(compactPendingHtml, /data-density="compact"/);
  });

  await test('5. Form, FormDialog, and formSurface accept and compose onLifecycleChange cleanly without effect loops', () => {
    const surface = formSurface<DraftValues>({
      title: 'Issue editor',
      initialValue: { title: 'Initial' },
      onSubmit: okSubmit,
      submitLabel: 'Save',
      onLifecycleChange: () => undefined,
      children: null,
    });

    const formHtml = renderToStaticMarkup(resolveSurfaceRecord(surface).render(undefined, SURFACE_HOST));
    assert.match(formHtml, /<form/);
    assert.match(formHtml, /Save/);

    const dialogHtml = renderToStaticMarkup(
      createElement(FormDialog<DraftValues>, {
        isOpen: false,
        onOpenChange: () => undefined,
        title: 'Edit issue',
        initialValue: { title: 'Initial' },
        onSubmit: okSubmit,
        submitLabel: 'Save',
        onLifecycleChange: () => undefined,
        children: null,
      }),
    );
    assert.equal(typeof dialogHtml, 'string');

    const formSource = readFileSync(resolve(REPO_ROOT, 'packages/forms/src/form-transaction.tsx'), 'utf8');
    // Callback stored in ref so inline handlers do not re-trigger the lifecycle effect loop
    assert.match(formSource, /onLifecycleChangeRef\.current\?\.\(\{ isDirty, isSubmitting \}\)/);
    assert.match(formSource, /\}, \[isDirty, isSubmitting\]\)/);
    // Resets dirty/submitting state on unmount
    assert.match(formSource, /onLifecycleChangeRef\.current\?\.\(\{ isDirty: false, isSubmitting: false \}\)/);
    // FormDialog composes consumer onLifecycleChange with internal discard state
    assert.match(formSource, /onLifecycleChange=\{handleLifecycleChange\}/);
    void Form;
  });

  await test('6. count BarChart with integerTicks renders [0, 1, 2] with zero fractional ticks', () => {
    // Low-level linearTicks minStep
    assert.deepEqual(linearTicks([0, 2], 5, { minStep: 1 }), [0, 1, 2]);
    assert.deepEqual(linearTicks([0, 1], 5, { minStep: 1 }), [0, 1]);
    assert.deepEqual(linearTicks([0, 2], 5), [0, 0.5, 1, 1.5, 2]);

    // axisTicks with explicit integerTicks overrides default decimal format
    const integerAxis = axisTicks({
      axis: { label: 'Issues', format: { style: 'decimal' }, integerTicks: true },
      domain: [0, 2],
      length: 260,
      spacing: 56,
      locale: 'en-US',
      hasTitle: true,
    });
    assert.deepEqual(integerAxis.values, [0, 1, 2]);
    assert.deepEqual(integerAxis.labels, ['0', '1', '2']);

    // Rendered BarChart with domain [0, 2] and integerTicks: true
    const chartHtml = renderToStaticMarkup(
      createElement(BarChart, {
        title: 'Open issues by priority',
        locale: 'en-US',
        domain: [0, 2],
        integerTicks: true,
        valueFormat: { style: 'decimal' },
        categories: [
          { id: 'p0', label: 'Urgent' },
          { id: 'p1', label: 'High' },
        ],
        series: [{ id: 'count', label: 'Issues', values: [1, 2] }],
      }),
    );

    assert.match(chartHtml, />0<\/text>/);
    assert.match(chartHtml, />1<\/text>/);
    assert.match(chartHtml, />2<\/text>/);
    assert.doesNotMatch(chartHtml, />0\.5<\/text>/);
    assert.doesNotMatch(chartHtml, />1\.5<\/text>/);

    // chartSurface({ chart: 'bar' }) forwards integerTicks cleanly
    const barSurface = chartSurface({
      chart: 'bar',
      title: 'Issues closed',
      props: {
        locale: 'en-US',
        domain: [0, 2],
        integerTicks: true,
        valueFormat: { style: 'decimal' },
        categories: [{ id: 'mon', label: 'Mon' }],
        series: [{ id: 'closed', label: 'Closed', values: [2] }],
      },
    });
    const barSurfaceHtml = renderToStaticMarkup(resolveSurfaceRecord(barSurface).render(undefined, SURFACE_HOST));
    assert.doesNotMatch(barSurfaceHtml, />0\.5<\/text>/);
    assert.doesNotMatch(barSurfaceHtml, />1\.5<\/text>/);
  });
});
