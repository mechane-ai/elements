import { transformSync } from '@swc/core';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import type {
  AtomicTableQuery,
  CollectionBulkAction,
  CollectionPageProps,
  CollectionQueryState,
  CollectionRead,
  CollectionSectionProps,
  ControlledTableQuery,
  DataTableColumn,
  DetailItem,
  SelectionScope,
  SelectionSnapshot,
  SurfaceDescriptor,
  collectionSurface,
  detailItems,
  detailsSurface,
  metricsSurface,
} from '../packages/collections/src/index.ts';
import {
  buildAtomicTableControls,
  createQueryCodec,
  executeClearAll,
  getQueryHistoryMode,
} from '../packages/collections/src/query-codec.ts';
import type { CollectionQueryChangeDetails } from '../packages/collections/src/query-codec.ts';
import {
  createSelectionSnapshot,
  resolveBulkActionConfirmation,
  stageBulkAction,
} from '../packages/collections/src/selection.ts';
import { compareSortValues, sortTableRows } from '../packages/collections/src/table-sort.ts';
import type { PageRead, ReadState } from '../packages/feedback/src/index.ts';
import { isSurface, resolveSurfaceRecord } from '../packages/foundations/src/surface-descriptor.ts';
import type { Surface } from '../packages/foundations/src/surface-descriptor.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

// Compile-time checks: destructive bulk action requires confirm; CollectionPage accepts ReadState + resourceKey + atomic query.
const validDestructiveBulkAction: CollectionBulkAction<'Delete selected'> = {
  id: 'delete',
  label: 'Delete selected',
  consequence: 'destructive',
  confirm: (snapshot) => ({ title: `Delete ${snapshot.count} items?`, description: 'This cannot be undone.' }),
  onRun: async () => {},
};

// @ts-expect-error consequence: 'destructive' requires confirm on CollectionBulkAction
const invalidDestructiveBulkAction: CollectionBulkAction<'Delete selected'> = {
  id: 'delete',
  label: 'Delete selected',
  consequence: 'destructive',
  onRun: async () => {},
};

type SampleRow = { readonly id: string; readonly name: string; readonly status: string; readonly score: number | null };

const sampleReadState: PageRead<ReadonlyArray<SampleRow>> = {
  status: 'ready',
  data: [],
  resourceKey: 'runs:division-a',
};

const sampleLegacyRead: CollectionRead<SampleRow> = { state: 'ready', rows: [] };

const sampleAtomicQuery: AtomicTableQuery<{ readonly status: string }> = {
  mode: 'atomic',
  value: { search: '', filters: { status: '' }, page: 1, offset: 0 },
  filters: [
    {
      id: 'status',
      label: 'Status',
      defaultValue: '',
      options: [
        { value: '', label: 'All' },
        { value: 'Busy', label: 'Busy' },
      ],
    },
  ],
  onQueryChange: (_next, _details) => {},
};

const sampleCollectionSurface = {} as Surface<'collection', ReadonlyArray<SampleRow>>;

const sampleCollectionPageProps: CollectionPageProps<ReadonlyArray<SampleRow>, 'runs'> = {
  title: 'Runs',
  read: sampleReadState,
  body: { kind: 'single', surface: sampleCollectionSurface },
};

const sampleControlledQueryWithClearAll: ControlledTableQuery = {
  mode: 'controlled',
  search: { value: '', onChange: () => {} },
  filters: { reason: 'No filters on summary' },
  onClearAll: () => {},
};

export type Collections01300TypeContracts = readonly [
  typeof validDestructiveBulkAction,
  typeof invalidDestructiveBulkAction,
  typeof sampleReadState,
  typeof sampleAtomicQuery,
  ReadState<ReadonlyArray<SampleRow>>,
  typeof sampleLegacyRead,
  typeof sampleCollectionPageProps,
  typeof sampleControlledQueryWithClearAll,
  CollectionSectionProps<SampleRow>,
  typeof detailItems,
  typeof collectionSurface,
  typeof detailsSurface,
  typeof metricsSurface,
  DataTableColumn<SampleRow>,
  DetailItem,
  SelectionScope,
  SelectionSnapshot,
  SurfaceDescriptor<'collection'>,
  CollectionQueryState<{ readonly status: string }>,
];

await describe('1. Atomic CollectionQuery and clearAll() stale-closure fix', async () => {
  await test('reproduces stale-closure clearAll bug with separate setters and proves atomic mode fixes it in one call', () => {
    // 1. Reproduce the stale-closure bug: two sequential setters closing over the same render snapshot.
    let staleClosureState = { search: 'alpha', status: 'Busy' };
    const snapshotFromRender = staleClosureState;
    let legacyCalls = 0;

    executeClearAll({
      filters: [
        {
          value: snapshotFromRender.status,
          defaultValue: '',
          onChange: (nextStatus) => {
            legacyCalls += 1;
            staleClosureState = { ...snapshotFromRender, status: nextStatus };
          },
        },
      ],
      search: {
        value: snapshotFromRender.search,
        onChange: (nextSearch) => {
          legacyCalls += 1;
          // Stale closure overwrites the filter clear and restores status: 'Busy'!
          staleClosureState = { ...snapshotFromRender, search: nextSearch };
        },
      },
    });

    assert.equal(legacyCalls, 2);
    assert.equal(staleClosureState.search, '');
    assert.equal(staleClosureState.status, 'Busy', 'Reproduced bug: sequential setters restore stale filter value');

    // 2. Fix via mode: 'atomic' (single onQueryChange callback per clearAll gesture).
    let atomicState: CollectionQueryState<{ readonly status: string }> = {
      search: 'alpha',
      filters: { status: 'Busy' },
      sort: { columnId: 'score', direction: 'descending' },
      page: 4,
      offset: 75,
    };
    const recorded: Array<{
      readonly next: CollectionQueryState<{ readonly status: string }>;
      readonly details: CollectionQueryChangeDetails;
    }> = [];

    const controls = buildAtomicTableControls({
      mode: 'atomic',
      value: atomicState,
      filters: [
        {
          id: 'status',
          label: 'Status',
          defaultValue: '',
          options: [
            { value: '', label: 'All' },
            { value: 'Busy', label: 'Busy' },
            { value: 'Idle', label: 'Idle' },
          ],
        },
      ],
      onQueryChange(next, details) {
        recorded.push({ next, details });
        atomicState = next;
      },
    });

    executeClearAll({ onClearAll: controls.onClearAll, filters: controls.filters, search: controls.search });

    assert.equal(recorded.length, 1, 'clearAll must emit exactly one atomic onQueryChange call');
    assert.equal(atomicState.search, '');
    assert.equal(atomicState.filters.status, '', 'Filter must stay cleared and never revert to Busy');
    assert.equal(atomicState.page, 1);
    assert.equal(atomicState.offset, 0);
    assert.deepEqual(atomicState.sort, { columnId: 'score', direction: 'descending' });
    assert.deepEqual(recorded[0]?.details, { kind: 'clear-all', history: 'push', reason: 'clear-all' });
  });

  await test('resets page to 1 (offset 0) atomically on search, filter, and sort changes with proper history modes', () => {
    const initialState: CollectionQueryState<{ readonly status: string }> = {
      search: '',
      filters: { status: '' },
      sort: undefined,
      page: 3,
      offset: 50,
    };
    const calls: Array<{
      readonly next: CollectionQueryState<{ readonly status: string }>;
      readonly details: CollectionQueryChangeDetails;
    }> = [];

    const controls = buildAtomicTableControls({
      mode: 'atomic',
      value: initialState,
      filters: [
        {
          id: 'status',
          label: 'Status',
          defaultValue: '',
          options: [
            { value: '', label: 'All' },
            { value: 'Busy', label: 'Busy' },
          ],
        },
      ],
      onQueryChange(next, details) {
        calls.push({ next, details });
      },
    });

    const changeDetails = { source: 'mouse' as const, cancel: () => {}, canceled: false };

    // Continuous search typing -> replace history + reset page to 1 / offset 0
    controls.search?.onChange('alpha', { ...changeDetails, reason: 'input-change' });
    assert.equal(calls[0]?.next.search, 'alpha');
    assert.equal(calls[0]?.next.page, 1);
    assert.equal(calls[0]?.next.offset, 0);
    assert.equal(calls[0]?.details.kind, 'search');
    assert.equal(calls[0]?.details.history, 'replace');

    // Deliberate search clear -> push history
    controls.search?.onChange('', { ...changeDetails, reason: 'clear-press' });
    assert.equal(calls[1]?.details.history, 'push');

    // Filter change -> push history + reset page/offset
    controls.filters[0]?.onChange('Busy', { ...changeDetails, reason: 'item-press' });
    assert.equal(calls[2]?.next.filters.status, 'Busy');
    assert.equal(calls[2]?.next.page, 1);
    assert.equal(calls[2]?.next.offset, 0);
    assert.equal(calls[2]?.details.kind, 'filter');
    assert.equal(calls[2]?.details.filterId, 'status');
    assert.equal(calls[2]?.details.history, 'push');

    // Sort change -> push history + reset page/offset
    controls.onSortChange(
      { columnId: 'score', direction: 'descending' },
      { ...changeDetails, reason: 'trigger-press' },
    );
    assert.deepEqual(calls[3]?.next.sort, { columnId: 'score', direction: 'descending' });
    assert.equal(calls[3]?.next.page, 1);
    assert.equal(calls[3]?.next.offset, 0);
    assert.equal(calls[3]?.details.kind, 'sort');
    assert.equal(calls[3]?.details.history, 'push');

    // Controlled mode optional onClearAll fires once without invoking per-field setters
    let controlledClearAllCalls = 0;
    let perFieldCalls = 0;

    executeClearAll({
      onClearAll: () => {
        controlledClearAllCalls += 1;
      },
      filters: [
        {
          value: 'Busy',
          defaultValue: '',
          onChange: () => {
            perFieldCalls += 1;
          },
        },
      ],
      search: {
        value: 'alpha',
        onChange: () => {
          perFieldCalls += 1;
        },
      },
    });

    assert.equal(controlledClearAllCalls, 1);
    assert.equal(perFieldCalls, 0);
  });

  await test('atomic clearAll invokes external chip removal callbacks and resets all filter keys so isFiltered becomes false', () => {
    const removedChips: string[] = [];
    let chips: Array<{ readonly id: string; readonly label: string; readonly onRemove: () => void }> = [
      {
        id: 'env',
        label: 'Env: prod',
        onRemove: () => {
          removedChips.push('env');
          chips = chips.filter((chip) => chip.id !== 'env');
        },
      },
      {
        id: 'owner',
        label: 'Owner: me',
        onRemove: () => {
          removedChips.push('owner');
          chips = chips.filter((chip) => chip.id !== 'owner');
        },
      },
    ];

    let state: CollectionQueryState<{ readonly status: string; readonly hiddenKey: string }> = {
      search: 'latency',
      filters: { status: 'Busy', hiddenKey: 'stale-value' },
      page: 2,
      offset: 25,
    };

    const controls = buildAtomicTableControls({
      mode: 'atomic',
      value: state,
      filters: [
        {
          id: 'status',
          label: 'Status',
          defaultValue: '',
          options: [
            { value: '', label: 'All' },
            { value: 'Busy', label: 'Busy' },
          ],
        },
      ],
      chips,
      onQueryChange(next) {
        state = next;
      },
    });

    assert.equal(controls.isFiltered, true);

    executeClearAll({
      onClearAll: controls.onClearAll,
      filters: controls.filters,
      chips: controls.chips,
      search: controls.search,
    });

    assert.deepEqual(removedChips, ['env', 'owner']);
    assert.equal(chips.length, 0);
    assert.equal(state.search, '');
    assert.equal(state.filters.status, '');
    assert.equal(state.filters.hiddenKey, '');
    assert.equal(state.page, 1);
    assert.equal(state.offset, 0);

    const afterControls = buildAtomicTableControls({
      mode: 'atomic',
      value: state,
      filters: [
        {
          id: 'status',
          label: 'Status',
          defaultValue: '',
          options: [
            { value: '', label: 'All' },
            { value: 'Busy', label: 'Busy' },
          ],
        },
      ],
      chips,
      onQueryChange(next) {
        state = next;
      },
    });

    assert.equal(afterControls.isFiltered, false, 'isFiltered must become false after atomic clearAll');

    // Docs alignment: collections reference uses unified Action vocabulary (kind: 'local' / 'mutate').
    const collectionsDoc = readFileSync(resolve(REPO_ROOT, 'skills/use-elements/references/collections.md'), 'utf8');
    assert.doesNotMatch(collectionsDoc, /kind:\s*'(?:create|export)'/);
    assert.match(collectionsDoc, /kind:\s*'local'/);
    assert.match(collectionsDoc, /kind:\s*'mutate'/);
  });
});

await describe('2. Router-agnostic createQueryCodec', async () => {
  await test('round-trips search, filters, sort, and page cleanly and sanitizes unknown URL values', () => {
    const codec = createQueryCodec({
      filters: [
        {
          id: 'status',
          defaultValue: '',
          options: [
            { value: '', label: 'All' },
            { value: 'Busy', label: 'Busy' },
            { value: 'Idle', label: 'Idle' },
          ],
        },
        {
          id: 'owner',
          defaultValue: 'all',
          options: [
            { value: 'all', label: 'All owners' },
            { value: 'me', label: 'Mine' },
          ],
        },
      ],
      columns: [
        { id: 'name', canSort: true },
        { id: 'score', canSort: true },
        { id: 'notes', canSort: false },
      ],
      pageSize: 25,
    });

    assert.deepEqual(codec.sortableColumns, ['name', 'score']);
    assert.deepEqual(codec.defaults, { search: '', filters: { status: '', owner: 'all' }, page: 1, offset: 0 });
    assert.equal(codec.serialize(codec.defaults).toString(), '');

    const activeState: CollectionQueryState<{ readonly status: string; readonly owner: string }> = {
      search: 'alpha run',
      filters: { status: 'Busy', owner: 'me' },
      sort: { columnId: 'score', direction: 'descending' },
      page: 3,
      offset: 50,
    };

    const encoded = codec.serialize(activeState);
    const decoded = codec.parse(encoded);

    assert.deepEqual(decoded, activeState);
    assert.deepEqual(codec.parse(`?${encoded.toString()}`), activeState);
    assert.deepEqual(
      codec.parse({ q: 'alpha run', status: 'Busy', owner: 'me', sort: 'score', dir: 'desc', page: '3' }),
      activeState,
    );

    // Untrusted / tampered URL parameters fall back cleanly to defaults
    const sanitized = codec.parse('?status=INJECTED&owner=unknown&sort=notes&dir=desc&page=-4');

    assert.deepEqual(sanitized, codec.defaults);

    // History mode classification
    assert.equal(codec.historyMode({ kind: 'search', reason: 'input-change' }), 'replace');
    assert.equal(codec.historyMode({ kind: 'search' }), 'replace');
    assert.equal(codec.historyMode({ kind: 'search', reason: 'clear-press' }), 'push');
    assert.equal(codec.historyMode({ kind: 'filter', reason: 'item-press' }), 'push');
    assert.equal(codec.historyMode({ kind: 'page' }), 'push');
    assert.equal(codec.historyMode({ kind: 'sort' }), 'push');
    assert.equal(codec.historyMode({ kind: 'clear-all' }), 'push');
    assert.equal(getQueryHistoryMode('submit', 'enter-key'), 'push');
  });

  await test('round-trips explicitly cleared sort when defaultSort is configured', () => {
    const codec = createQueryCodec({
      sortableColumns: ['createdAt', 'score'],
      defaultSort: { columnId: 'createdAt', direction: 'descending' },
    });

    assert.deepEqual(codec.defaults.sort, { columnId: 'createdAt', direction: 'descending' });
    assert.equal(codec.serialize(codec.defaults).toString(), '');

    const unsorted: CollectionQueryState = { search: '', filters: {}, sort: undefined, page: 1, offset: 0 };
    const serialized = codec.serialize(unsorted);

    assert.equal(serialized.get('sort'), 'none');
    assert.equal(codec.parse(serialized).sort, undefined);
  });
});

await describe('3. Real local sorting in DataTable and table-query', async () => {
  await test('sorts numbers numerically, strings via localeCompare, and keeps null/undefined/NaN last in both asc and desc', () => {
    type Row = { readonly id: string; readonly name: string | null; readonly score: number | null | undefined };

    const rows: ReadonlyArray<Row> = [
      { id: 'r1', name: 'Charlie', score: null },
      { id: 'r2', name: 'Alpha', score: 10 },
      { id: 'r3', name: null, score: Number.NaN },
      { id: 'r4', name: 'Beta', score: 2 },
      { id: 'r5', name: 'Delta', score: undefined },
      { id: 'r6', name: 'Echo', score: -5 },
    ];

    const columns = [
      { id: 'name', canSort: true, sortValue: (row: Row) => row.name },
      { id: 'score', canSort: true, sortValue: (row: Row) => row.score },
    ];

    // Numeric ascending: -5, 2, 10, then missing values in original relative order (r1, r3, r5)
    const numAsc = sortTableRows(rows, columns, { columnId: 'score', direction: 'ascending' });

    assert.deepEqual(
      numAsc.map((r) => r.id),
      ['r6', 'r4', 'r2', 'r1', 'r3', 'r5'],
    );

    // Numeric descending: 10, 2, -5, then missing values STILL at the end (r1, r3, r5)
    const numDesc = sortTableRows(rows, columns, { columnId: 'score', direction: 'descending' });

    assert.deepEqual(
      numDesc.map((r) => r.id),
      ['r2', 'r4', 'r6', 'r1', 'r3', 'r5'],
    );

    // String ascending: Alpha, Beta, Charlie, Delta, Echo, then null at end
    const strAsc = sortTableRows(rows, columns, { columnId: 'name', direction: 'ascending' });

    assert.deepEqual(
      strAsc.map((r) => r.id),
      ['r2', 'r4', 'r1', 'r5', 'r6', 'r3'],
    );

    // String descending: Echo, Delta, Charlie, Beta, Alpha, then null STILL at end
    const strDesc = sortTableRows(rows, columns, { columnId: 'name', direction: 'descending' });

    assert.deepEqual(
      strDesc.map((r) => r.id),
      ['r6', 'r5', 'r1', 'r4', 'r2', 'r3'],
    );

    // Unsorted preserves input reference
    assert.equal(sortTableRows(rows, columns, undefined), rows);

    // Direct comparator contract check
    assert.ok(compareSortValues(2, 10, 'ascending') < 0);
    assert.ok(compareSortValues(2, 10, 'descending') > 0);
    assert.equal(compareSortValues(null, 5, 'ascending'), 1);
    assert.equal(compareSortValues(null, 5, 'descending'), 1);
    assert.equal(compareSortValues(Number.NaN, 5, 'descending'), 1);
    assert.equal(compareSortValues(5, undefined, 'descending'), -1);
  });

  await test('wires local sorting in table-query.tsx and brands tableColumns.* with createInternalTableColumn', () => {
    const tableQuerySource = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/table-query.tsx'), 'utf8');
    const columnsSource = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/columns.tsx'), 'utf8');
    const dataTableSource = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/data-table.tsx'), 'utf8');

    assert.match(tableQuerySource, /sortTableRows\(filteredRows, columns, effectiveSort\)/);
    assert.match(dataTableSource, /sortTableRows\(rows, columns, activeSort\)/);
    assert.match(columnsSource, /createInternalTableColumn\(/);
  });
});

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

await describe('4. Typed detailItems.* formatters', async () => {
  await test('formats text, percent (with unit-scale dev guard), ratio, duration, currency, copyId, status, timestamp, and link', async () => {
    const { createDetailItems } = await import('../packages/collections/src/detail-items-model.ts');
    const { resolveDetailItem } = await import('../packages/collections/src/inspector.tsx');
    const CopyValue = ({ value, label, children }: { value: string; label: string; children?: ReactNode }) =>
      createElement('copy-value', { value, label }, children);
    const Identifier = ({ title, children }: { title?: string; children?: ReactNode }) =>
      createElement('identifier', { title }, children);
    const Status = ({ tone, children }: { tone?: string; children?: ReactNode }) =>
      createElement('status', { tone }, children);
    const Timestamp = ({ dateTime, label, title }: { dateTime: string; label: string; title?: string }) =>
      createElement('timestamp', { dateTime, label, title });
    const TextLink = ({
      href,
      onNavigate,
      children,
    }: {
      href: string;
      onNavigate?: (() => void) | undefined;
      children?: ReactNode;
    }) => createElement('text-link', { href, onNavigate }, children);

    const items = createDetailItems({ CopyValue, Identifier, Status, Timestamp, TextLink });

    // text
    assert.deepEqual(resolveDetailItem(items.text('Model', 'claude-sonnet')), {
      label: 'Model',
      value: 'claude-sonnet',
    });
    assert.deepEqual(resolveDetailItem(items.text('Model', null)), { label: 'Model', value: '—' });
    assert.deepEqual(resolveDetailItem(items.text('Model', '')), { label: 'Model', value: '—' });
    assert.deepEqual(resolveDetailItem(items.text('Retries', 3)), { label: 'Retries', value: '3' });

    // percent (default unit scale 0-1 + dev guard)
    assert.deepEqual(resolveDetailItem(items.percent('Pass rate', 0.875)), { label: 'Pass rate', value: '87.5%' });
    assert.deepEqual(resolveDetailItem(items.percent('Pass rate', 87.5, { scale: '0-100' })), {
      label: 'Pass rate',
      value: '87.5%',
    });
    assert.deepEqual(resolveDetailItem(items.percent('Gain', 1.5, { allowOver100: true })), {
      label: 'Gain',
      value: '150.0%',
    });
    assert.deepEqual(resolveDetailItem(items.percent('Pass rate', null)), { label: 'Pass rate', value: '—' });
    assert.throws(() => items.percent('Pass rate', 87.5), RangeError);

    // ratio
    assert.deepEqual(resolveDetailItem(items.ratio('Passed', 18, 20)), { label: 'Passed', value: '18 / 20' });
    assert.deepEqual(resolveDetailItem(items.ratio('Passed', 18, null)), { label: 'Passed', value: '—' });

    // duration
    assert.deepEqual(resolveDetailItem(items.duration('Latency', 1250)), { label: 'Latency', value: '1.3s' });
    assert.deepEqual(resolveDetailItem(items.duration('Runtime', 192_000)), { label: 'Runtime', value: '3m 12s' });
    assert.deepEqual(resolveDetailItem(items.duration('Runtime', undefined)), { label: 'Runtime', value: '—' });

    // currency (usd and microUsd)
    assert.deepEqual(resolveDetailItem(items.currency('Cost', { usd: 12.4 })), { label: 'Cost', value: '$12.40' });
    assert.deepEqual(resolveDetailItem(items.currency('Cost', { microUsd: 12_400_000 })), {
      label: 'Cost',
      value: '$12.40',
    });
    assert.deepEqual(resolveDetailItem(items.currency('Cost', { microUsd: null })), { label: 'Cost', value: '—' });

    // copyId (<CopyValue> wrapping <Identifier>)
    const copyItem = resolveDetailItem(items.copyId('Run ID', 'run_abc123'));

    assert.equal(copyItem.label, 'Run ID');
    assert.equal(isValidElement(copyItem.value), true);
    const copyEl = copyItem.value as ReactElement<{
      value: string;
      label: string;
      children: ReactElement<{ title: string; children: string }>;
    }>;

    assert.equal(copyEl.type, CopyValue);
    assert.equal(copyEl.props.value, 'run_abc123');
    assert.equal(copyEl.props.label, 'Run ID');
    assert.equal(copyEl.props.children.type, Identifier);
    assert.equal(copyEl.props.children.props.title, 'run_abc123');
    assert.equal(copyEl.props.children.props.children, 'run_abc123');
    assert.deepEqual(resolveDetailItem(items.copyId('Run ID', null)), { label: 'Run ID', value: '—' });

    // status
    const statusItem = resolveDetailItem(items.status('State', 'Healthy', 'positive'));
    const statusEl = statusItem.value as ReactElement<{ tone: string; children: string }>;

    assert.equal(statusEl.type, Status);
    assert.equal(statusEl.props.tone, 'positive');
    assert.equal(statusEl.props.children, 'Healthy');

    // timestamp
    const epochMs = Date.UTC(2026, 0, 15, 12, 30, 0);
    const tsItem = resolveDetailItem(
      items.timestamp('Started', new Date(epochMs), { format: 'relative', nowMs: epochMs + 120_000 }),
    );
    const tsEl = tsItem.value as ReactElement<{ dateTime: string; label: string; title?: string }>;

    assert.equal(tsEl.type, Timestamp);
    assert.equal(tsEl.props.dateTime, '2026-01-15T12:30:00.000Z');
    assert.match(tsEl.props.label, /2m ago/i);
    assert.ok(typeof tsEl.props.title === 'string' && tsEl.props.title.length > 0);
    assert.deepEqual(resolveDetailItem(items.timestamp('Started', 'not-a-date')), { label: 'Started', value: '—' });

    // link
    const onNavigate = () => {};
    const linkItem = resolveDetailItem(items.link('Trace', 'Open trace', '/traces/42', onNavigate));
    const linkEl = linkItem.value as ReactElement<{ href: string; onNavigate: () => void; children: string }>;

    assert.equal(linkEl.type, TextLink);
    assert.equal(linkEl.props.href, '/traces/42');
    assert.equal(linkEl.props.onNavigate, onNavigate);
    assert.equal(linkEl.props.children, 'Open trace');
    assert.deepEqual(resolveDetailItem(items.link('Trace', 'Open trace', null)), { label: 'Trace', value: '—' });

    // Verify detail-items.ts binds the real UI components
    const detailItemsSource = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/detail-items.ts'), 'utf8');

    assert.match(detailItemsSource, /CopyValue, Identifier, Status, TextLink/);
    assert.match(
      detailItemsSource,
      /createDetailItems\(\{[\s\S]*CopyValue[\s\S]*Identifier[\s\S]*Status[\s\S]*Timestamp[\s\S]*TextLink/,
    );
  });
});

await describe('5. Scoped bulk selection with immutable snapshot', async () => {
  await test('captures an immutable snapshot when staging/opening confirmation so live selection mutations never alter onRun', async () => {
    const liveSelected = new Set<string>(['run-1', 'run-2']);
    let executedSnapshot: SelectionSnapshot | undefined;

    const bulkAction: CollectionBulkAction<'Archive selected'> = {
      id: 'archive',
      label: 'Archive selected',
      consequence: 'destructive',
      confirm: (snapshot) => ({ title: `Archive ${snapshot.count} runs?`, description: `Scope: ${snapshot.scope}` }),
      onRun: async (snapshot) => {
        executedSnapshot = snapshot;
      },
    };

    // Snapshot captured at dialog-open time
    const staged = stageBulkAction({ action: bulkAction, selectedIds: liveSelected, scope: 'page' });

    assert.equal(Object.isFrozen(staged.snapshot), true);
    assert.equal(Object.isFrozen(staged.snapshot.ids), true);
    assert.deepEqual(staged.snapshot, { ids: ['run-1', 'run-2'], scope: 'page', count: 2 });
    assert.equal(staged.confirmation?.title, 'Archive 2 runs?');

    // Simulate live updates while the confirmation dialog is open
    liveSelected.delete('run-1');
    liveSelected.add('run-999');
    liveSelected.add('run-1000');

    // User clicks Confirm -> onRun must receive the frozen original snapshot, NOT the mutated live Set!
    await staged.execute();

    assert.deepEqual(executedSnapshot, { ids: ['run-1', 'run-2'], scope: 'page', count: 2 });
    assert.equal(Object.isFrozen(executedSnapshot), true);

    // all-matching scope reports totalMatchingCount
    const allMatching = createSelectionSnapshot({
      selectedIds: ['run-1', 'run-2'],
      scope: 'all-matching',
      totalMatchingCount: 240,
    });

    assert.deepEqual(allMatching, { ids: ['run-1', 'run-2'], scope: 'all-matching', count: 240 });
    assert.equal(resolveBulkActionConfirmation(bulkAction, allMatching)?.title, 'Archive 240 runs?');
  });

  await test('wires "Select this page", "Clear selection", MutationButton, and ConfirmDialog across rows and collection page', () => {
    const rowsSource = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/data-table-rows.tsx'), 'utf8');
    const barSource = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/bulk-selection-bar.tsx'), 'utf8');
    const pageSource = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/collection-page.tsx'), 'utf8');

    assert.match(rowsSource, /Select this page/);
    assert.match(barSource, /Clear selection/);
    assert.match(barSource, /<MutationButton/);
    assert.match(barSource, /<ConfirmDialog/);
    assert.match(barSource, /stageBulkAction/);
    assert.match(pageSource, /<BulkSelectionBar/);
  });
});

await describe('6. ReadState / ReadView resourceKey alignment and Surface Descriptors', async () => {
  await test('creates opaque WeakMap-registered Surfaces via collectionSurface, detailsSurface, and metricsSurface', async () => {
    const {
      collectionSurface: makeCollection,
      detailsSurface: makeDetails,
      metricsSurface: makeMetrics,
    } = await import('../packages/collections/src/surfaces.tsx');
    const { detailItems: makeDetailItems } = await import('../packages/collections/src/detail-items.ts');

    const colSurface = makeCollection<SampleRow>({
      title: 'Evaluations',
      read: { status: 'ready', data: [] },
      columns: [],
      getRowId: (row) => row.id,
      rowAction: { href: (row) => `/runs/${row.id}` },
      query: { mode: 'local', search: { reason: 'none' }, filters: { reason: 'none' } },
    });

    assert.equal(isSurface(colSurface), true);
    assert.equal(Object.isFrozen(colSurface), true);
    assert.deepEqual(Object.keys(colSurface), []);
    const colRecord = resolveSurfaceRecord(colSurface);

    assert.equal(colRecord.kind, 'collection');
    assert.equal(colRecord.bleed, 'full');
    assert.equal(colRecord.title, 'Evaluations');
    assert.equal(typeof colRecord.renderPlaceholder, 'function');

    const detSurface = makeDetails({ fields: [makeDetailItems.text('Model', 'v1')] });

    assert.equal(isSurface(detSurface), true);
    const detRecord = resolveSurfaceRecord(detSurface);

    assert.equal(detRecord.kind, 'detail');
    assert.equal(detRecord.bleed, 'inset');
    assert.equal(typeof detRecord.renderPlaceholder, 'function');

    const metSurface = makeMetrics({ items: [{ label: 'Pass rate', value: '95%' }] });

    assert.equal(isSurface(metSurface), true);
    const metRecord = resolveSurfaceRecord(metSurface);

    assert.equal(metRecord.kind, 'metrics');
    assert.equal(metRecord.bleed, 'inset');
    assert.equal(typeof metRecord.renderPlaceholder, 'function');
  });

  await test('CollectionPage and CollectionSection pass resourceKey through to ReadView and deprecate CollectionRead', () => {
    const pageSource = readFileSync(resolve(REPO_ROOT, 'packages/collections/src/collection-page.tsx'), 'utf8');

    assert.match(pageSource, /@deprecated/);
    assert.match(pageSource, /export type CollectionRead<Row>/);
    assert.match(pageSource, /readonly resourceKey\?: string \| undefined/);
    assert.match(pageSource, /<ReadView[\s\S]*resourceKey/);
  });
});

loaderHook.deregister();
