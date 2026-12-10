import { CollectionPage, collectionSurface, createQueryCodec, tableColumns } from '@mechane-ai/elements/collections';
import type {
  CollectionQueryChangeDetails,
  CollectionQueryState,
  DataTableColumn,
} from '@mechane-ai/elements/collections';
import type { FreshnessState, PageRead, ReadState } from '@mechane-ai/elements/feedback';

export type Worker = { readonly id: string; readonly name: string; readonly status: 'Available' | 'Busy' };

export type WorkerFilters = { readonly status: string };

export type WorkerQuery = CollectionQueryState<WorkerFilters>;

export type WorkerPage = { readonly rows: ReadonlyArray<Worker>; readonly number: number; readonly hasNext: boolean };

export type WorkerRead = ReadState<WorkerPage>;

type CollectionProps = {
  readonly query: WorkerQuery;
  readonly result: WorkerRead;
  readonly onQueryChange: (query: WorkerQuery, details: CollectionQueryChangeDetails) => void;
  readonly workerHref: (worker: Worker) => string;
  readonly onOpen?: (worker: Worker) => void;
  readonly freshness?: FreshnessState | undefined;
};

const PAGE_SIZE = 3;

const statusOptions = [
  { value: '', label: 'All statuses' },
  { value: 'Available', label: 'Available' },
  { value: 'Busy', label: 'Busy' },
] as const;

const columns = [
  tableColumns.primary<Worker, true>({ id: 'name', label: 'Worker', canSort: true, text: (worker) => worker.name }),
  tableColumns.status<Worker>({
    id: 'status',
    label: 'Status',
    value: (worker) => worker.status,
    tone: (worker) => (worker.status === 'Available' ? 'positive' : 'warning'),
  }),
] satisfies ReadonlyArray<DataTableColumn<Worker>>;

export const workerQueryCodec = createQueryCodec({
  filters: [{ id: 'status', defaultValue: '', options: statusOptions }],
  columns,
  pageSize: PAGE_SIZE,
});

function toPageRead(result: WorkerRead): PageRead<WorkerPage> {
  const resourceKey = result.resourceKey ?? 'workers';

  if (result.status === 'ready') {
    return { status: 'ready', data: result.data, resourceKey };
  }

  if (result.status === 'pending') {
    return { status: 'pending', ...(result.data !== undefined && { data: result.data }), resourceKey };
  }

  return {
    status: 'failed',
    message: result.message,
    ...(result.kind !== undefined && { kind: result.kind }),
    ...(result.onRetry !== undefined && { onRetry: result.onRetry }),
    ...(result.data !== undefined && { data: result.data }),
    resourceKey,
  };
}

function deriveFreshness(result: WorkerRead): FreshnessState | undefined {
  if (result.data === undefined) {
    return undefined;
  }

  if (result.status === 'pending') {
    return { state: 'syncing' };
  }

  if (result.status === 'failed') {
    return result.onRetry === undefined
      ? undefined
      : { state: 'stale', message: result.message, onRetry: result.onRetry };
  }

  return { state: 'live' };
}

/**
 * Build a board feed, list, or server-paged collection with `CollectionPage` + `collectionSurface`, atomic
 * CollectionQuery (`mode: 'atomic'`), `createQueryCodec` URL serialization, typed `tableColumns.*`, live Freshness
 * in its header, and canonical navigation row actions. The route owns query state; the server authorizes, filters,
 * and sorts before paging.
 */
export function SearchableCollection({ query, result, onQueryChange, workerHref, onOpen, freshness }: CollectionProps) {
  const page = result.data;
  const isReady = result.status === 'ready';
  const headerFreshness = freshness ?? deriveFreshness(result);

  function goToPage(nextPage: number): void {
    onQueryChange({ ...query, page: nextPage, offset: (nextPage - 1) * PAGE_SIZE }, { kind: 'page', history: 'push' });
  }

  return (
    <CollectionPage
      title="Workers"
      read={toPageRead(result)}
      {...(headerFreshness !== undefined && { freshness: headerFreshness })}
      errorTitle="Could not load workers"
      body={{
        kind: 'single',
        surface: collectionSurface<Worker, WorkerPage, WorkerFilters>({
          caption: 'Workers',
          data: (current) => current.rows,
          columns,
          getRowId: (worker) => worker.id,
          query: {
            mode: 'atomic',
            value: query,
            search: { label: 'Find workers' },
            filters: [{ id: 'status', label: 'Status', defaultValue: '', options: statusOptions }],
            sortableColumns: workerQueryCodec.sortableColumns,
            pageSize: PAGE_SIZE,
            onQueryChange,
          },
          rowAction: {
            kind: 'navigation',
            label: (worker) => `Open ${worker.name}`,
            href: workerHref,
            ...(onOpen !== undefined && {
              onNavigate: (worker) => {
                onOpen(worker);
              },
            }),
          },
          ...(page !== undefined && {
            pagination: {
              description: `Page ${page.number}`,
              previous: { disabled: !isReady || query.page <= 1, onClick: () => goToPage(query.page - 1) },
              next: { disabled: !isReady || !page.hasNext, onClick: () => goToPage(query.page + 1) },
            },
          }),
          emptyTitle: 'No workers yet.',
          filteredEmptyTitle: 'No workers match your search or filters.',
        }),
      }}
    />
  );
}
