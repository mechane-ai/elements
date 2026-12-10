import type { ReactNode } from 'react';
import type { CollectionFilter, CollectionFilterDetails, FilterOption } from './collection-filters.tsx';
import type { CollectionSearch, CollectionSearchDetails, CollectionSubmitDetails } from './query-controls.tsx';
import type { DataTableSortDetails } from './table-results.tsx';
import type { DataTableSort } from './table-sort.ts';
import type { CollectionControlsProps } from './use-collection-controls.tsx';

export type CollectionQueryFilters = Readonly<Record<string, string>>;

export type QueryHistoryMode = 'push' | 'replace';

export type CollectionQueryChangeKind = 'search' | 'filter' | 'sort' | 'page' | 'clear-all' | 'submit';

export type CollectionQueryChangeDetails = {
  readonly kind: CollectionQueryChangeKind;
  /** Recommended router history transition: `'replace'` for continuous typing, `'push'` for deliberate gestures. */
  readonly history: QueryHistoryMode;
  readonly reason?: string | undefined;
  readonly filterId?: string | undefined;
};

export type CollectionQueryState<Filters extends CollectionQueryFilters = CollectionQueryFilters> = {
  readonly search: string;
  readonly filters: Filters;
  readonly sort?: DataTableSort | undefined;
  readonly page: number;
  readonly offset: number;
};

export type AtomicCollectionFilter<Key extends string = string> = {
  readonly id: Key;
  readonly label: string;
  readonly icon?: ReactNode;
  readonly defaultValue?: string | undefined;
  readonly options: ReadonlyArray<FilterOption>;
};

export type AtomicCollectionSearch = { readonly label?: string | undefined; readonly placeholder?: string | undefined };

export type QueryException = { readonly reason: string };

export type AtomicTableQuery<Filters extends CollectionQueryFilters = CollectionQueryFilters> = {
  readonly mode: 'atomic';
  readonly value: CollectionQueryState<Filters>;
  readonly filters:
    | readonly [
        AtomicCollectionFilter<Extract<keyof Filters, string>>,
        ...Array<AtomicCollectionFilter<Extract<keyof Filters, string>>>,
      ]
    | QueryException;
  readonly search?: AtomicCollectionSearch | boolean | QueryException | undefined;
  readonly sortableColumns?: ReadonlyArray<string> | undefined;
  readonly chips?: CollectionControlsProps['chips'];
  readonly pageSize?: number | undefined;
  readonly onQueryChange: (next: CollectionQueryState<Filters>, details: CollectionQueryChangeDetails) => void;
};

export type QueryCodecFilterDefinition<Id extends string = string, Value extends string = string> = {
  readonly id: Id;
  readonly defaultValue?: Value | undefined;
  readonly options: ReadonlyArray<{ readonly value: Value }>;
  /** Optional URL query parameter name override (defaults to `id`). */
  readonly param?: string | undefined;
};

export type QueryCodecColumnDefinition<Id extends string = string> = {
  readonly id: Id;
  readonly canSort?: boolean | undefined;
};

export type QueryCodecParamNames = {
  readonly search?: string | undefined;
  readonly sort?: string | undefined;
  readonly direction?: string | undefined;
  readonly page?: string | undefined;
};

export type QueryCodecConfig<
  Filters extends ReadonlyArray<QueryCodecFilterDefinition> = ReadonlyArray<QueryCodecFilterDefinition>,
> = {
  readonly filters?: Filters | undefined;
  /** Column definitions (only columns with `canSort === true` are sortable) or plain sortable column ID strings. */
  readonly columns?: ReadonlyArray<QueryCodecColumnDefinition | string> | undefined;
  /** Explicit sortable column IDs (shorthand alternative to `columns`). */
  readonly sortableColumns?: ReadonlyArray<string> | undefined;
  readonly defaultSort?: DataTableSort | undefined;
  readonly pageSize?: number | undefined;
  readonly params?: QueryCodecParamNames | undefined;
};

export type InferCodecFilters<Filters extends ReadonlyArray<QueryCodecFilterDefinition>> = Filters extends readonly []
  ? CollectionQueryFilters
  : { readonly [Item in Filters[number] as Item['id']]: string };

export type QuerySearchParamsInput =
  | URLSearchParams
  | string
  | Readonly<Record<string, string | ReadonlyArray<string> | undefined>>;

export type QueryCodec<Filters extends CollectionQueryFilters = CollectionQueryFilters> = {
  readonly defaults: CollectionQueryState<Filters>;
  readonly sortableColumns: ReadonlyArray<string>;
  readonly validFilterValues: Readonly<Record<string, ReadonlySet<string>>>;
  readonly parse: (searchParams: QuerySearchParamsInput) => CollectionQueryState<Filters>;
  readonly serialize: (state: CollectionQueryState<Filters>) => URLSearchParams;
  readonly historyMode: (details: Pick<CollectionQueryChangeDetails, 'kind' | 'reason'>) => QueryHistoryMode;
};

const DEFAULT_PARAM_NAMES = { search: 'q', sort: 'sort', direction: 'dir', page: 'page' } as const;

const NONE_SORT_SENTINEL = 'none';

/**
 * Maps a collection query change gesture to router history behavior: `'replace'` for continuous search typing and
 * `'push'` for deliberate filter, sort, pagination, submission, or clear-all transitions.
 */
export function getQueryHistoryMode(kind: CollectionQueryChangeKind, reason?: string | undefined): QueryHistoryMode {
  if (kind === 'search' && (reason === undefined || reason === 'input-change')) {
    return 'replace';
  }

  return 'push';
}

function toURLSearchParams(input: QuerySearchParamsInput): URLSearchParams {
  if (input instanceof URLSearchParams) {
    return input;
  }

  if (typeof input === 'string') {
    const trimmed = input.startsWith('?') ? input.slice(1) : input;

    return new URLSearchParams(trimmed);
  }

  const params = new URLSearchParams();

  for (const [key, raw] of Object.entries(input)) {
    if (typeof raw === 'string') {
      params.set(key, raw);
    } else if (Array.isArray(raw) && raw.length > 0 && typeof raw[0] === 'string') {
      params.set(key, raw[0]);
    }
  }

  return params;
}

function parseDirection(raw: string | null): DataTableSort['direction'] | undefined {
  if (raw === 'asc' || raw === 'ascending') {
    return 'ascending';
  }

  if (raw === 'desc' || raw === 'descending') {
    return 'descending';
  }

  return undefined;
}

function resolveSortableColumns(
  columns: ReadonlyArray<QueryCodecColumnDefinition | string> | undefined,
  sortableColumns: ReadonlyArray<string> | undefined,
): ReadonlyArray<string> {
  const seen = new Set<string>();

  if (columns !== undefined) {
    for (const column of columns) {
      if (typeof column === 'string') {
        seen.add(column);
      } else if (column.canSort === true) {
        seen.add(column.id);
      }
    }
  }

  if (sortableColumns !== undefined) {
    for (const id of sortableColumns) {
      seen.add(id);
    }
  }

  return Object.freeze(Array.from(seen));
}

function isSameSort(left: DataTableSort | undefined, right: DataTableSort | undefined): boolean {
  if (left === undefined && right === undefined) {
    return true;
  }

  if (left === undefined || right === undefined) {
    return false;
  }

  return left.columnId === right.columnId && left.direction === right.direction;
}

function normalizePage(raw: string | null): number {
  if (raw === null || !/^\d+$/.test(raw)) {
    return 1;
  }

  const parsed = Number.parseInt(raw, 10);

  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1;
}

function computeOffset(page: number, pageSize: number | undefined): number {
  const safePage = Number.isSafeInteger(page) && page >= 1 ? page : 1;

  return pageSize !== undefined && Number.isFinite(pageSize) && pageSize > 0 ? (safePage - 1) * pageSize : 0;
}

/**
 * Creates a zero-dependency, router-independent codec for `CollectionQueryState`. Infers valid filter values and
 * sortable column IDs from definitions, sanitizes untrusted URL params against those definitions, and classifies
 * continuous search typing (`'replace'`) vs deliberate navigation transitions (`'push'`).
 */
export function createQueryCodec<const Filters extends ReadonlyArray<QueryCodecFilterDefinition> = readonly []>(
  config: QueryCodecConfig<Filters> = {},
): QueryCodec<InferCodecFilters<Filters>> {
  const filterDefs = config.filters ?? [];
  const paramNames = {
    search: config.params?.search ?? DEFAULT_PARAM_NAMES.search,
    sort: config.params?.sort ?? DEFAULT_PARAM_NAMES.sort,
    direction: config.params?.direction ?? DEFAULT_PARAM_NAMES.direction,
    page: config.params?.page ?? DEFAULT_PARAM_NAMES.page,
  };
  const sortableColumns = resolveSortableColumns(config.columns, config.sortableColumns);
  const sortableSet: ReadonlySet<string> = new Set(sortableColumns);
  const enforceSortable = config.columns !== undefined || config.sortableColumns !== undefined;
  const pageSize = config.pageSize;

  const defaultFiltersRecord: Record<string, string> = {};
  const validFilterValuesRecord: Record<string, ReadonlySet<string>> = {};

  for (const filter of filterDefs) {
    const defaultValue = filter.defaultValue ?? '';
    const allowed = new Set<string>([defaultValue]);

    for (const option of filter.options) {
      allowed.add(option.value);
    }

    defaultFiltersRecord[filter.id] = defaultValue;
    validFilterValuesRecord[filter.id] = allowed;
  }

  const defaultSort =
    config.defaultSort !== undefined && (!enforceSortable || sortableSet.has(config.defaultSort.columnId))
      ? Object.freeze({ ...config.defaultSort })
      : undefined;

  const defaults: CollectionQueryState<InferCodecFilters<Filters>> = Object.freeze({
    search: '',
    filters: Object.freeze({ ...defaultFiltersRecord }) as InferCodecFilters<Filters>,
    ...(defaultSort !== undefined && { sort: defaultSort }),
    page: 1,
    offset: 0,
  });

  function isAllowedSortColumn(columnId: string): boolean {
    if (columnId.length === 0 || columnId === NONE_SORT_SENTINEL) {
      return false;
    }

    return !enforceSortable || sortableSet.has(columnId);
  }

  function parse(input: QuerySearchParamsInput): CollectionQueryState<InferCodecFilters<Filters>> {
    const params = toURLSearchParams(input);
    const search = params.get(paramNames.search) ?? '';
    const parsedFilters: Record<string, string> = {};

    for (const filter of filterDefs) {
      const defaultValue = defaultFiltersRecord[filter.id] ?? '';
      const raw = params.get(filter.param ?? filter.id);
      const allowed = validFilterValuesRecord[filter.id];

      parsedFilters[filter.id] = raw !== null && allowed?.has(raw) === true ? raw : defaultValue;
    }

    const rawSort = params.get(paramNames.sort);
    let sort: DataTableSort | undefined = defaultSort;

    if (rawSort === NONE_SORT_SENTINEL) {
      sort = undefined;
    } else if (rawSort !== null && isAllowedSortColumn(rawSort)) {
      const direction = parseDirection(params.get(paramNames.direction)) ?? 'ascending';

      sort = { columnId: rawSort, direction };
    }

    const page = normalizePage(params.get(paramNames.page));
    const offset = computeOffset(page, pageSize);

    return {
      search,
      filters: parsedFilters as InferCodecFilters<Filters>,
      ...(sort !== undefined && { sort }),
      page,
      offset,
    };
  }

  function serialize(state: CollectionQueryState<InferCodecFilters<Filters>>): URLSearchParams {
    const params = new URLSearchParams();

    if (state.search.length > 0) {
      params.set(paramNames.search, state.search);
    }

    for (const filter of filterDefs) {
      const defaultValue = defaultFiltersRecord[filter.id] ?? '';
      const allowed = validFilterValuesRecord[filter.id];
      const current = state.filters[filter.id] ?? defaultValue;

      if (current !== defaultValue && allowed?.has(current) === true) {
        params.set(filter.param ?? filter.id, current);
      }
    }

    if (!isSameSort(state.sort, defaultSort)) {
      if (state.sort === undefined) {
        params.set(paramNames.sort, NONE_SORT_SENTINEL);
      } else if (isAllowedSortColumn(state.sort.columnId)) {
        params.set(paramNames.sort, state.sort.columnId);
        params.set(paramNames.direction, state.sort.direction === 'descending' ? 'desc' : 'asc');
      }
    }

    const safePage = Number.isSafeInteger(state.page) && state.page >= 1 ? state.page : 1;

    if (safePage > 1) {
      params.set(paramNames.page, String(safePage));
    }

    return params;
  }

  return {
    defaults,
    sortableColumns,
    validFilterValues: Object.freeze(validFilterValuesRecord),
    parse,
    serialize,
    historyMode: (details) => getQueryHistoryMode(details.kind, details.reason),
  };
}

function checkException(exception: QueryException): void {
  if (exception.reason.trim().length === 0) {
    throw new Error('A table query exception requires a reason.');
  }
}

export type AtomicTableControlsResult = {
  readonly search: CollectionSearch | undefined;
  readonly filters: ReadonlyArray<CollectionFilter>;
  readonly chips?: CollectionControlsProps['chips'];
  readonly sort: DataTableSort | undefined;
  readonly onSortChange: (sort: DataTableSort | undefined, details: DataTableSortDetails) => void;
  readonly onClearAll: () => void;
  readonly isFiltered: boolean;
};

/**
 * Translates an `AtomicTableQuery` into collection search, filter, sort, and single-gesture `onClearAll` controls.
 * Every search, filter, sort, or clear-all transition resets `page` to `1` and `offset` to `0` atomically.
 */
export function buildAtomicTableControls<Filters extends CollectionQueryFilters>(
  query: AtomicTableQuery<Filters>,
): AtomicTableControlsResult {
  const searchSpec = query.search;

  if (typeof searchSpec === 'object' && searchSpec !== null && 'reason' in searchSpec) {
    checkException(searchSpec);
  }

  if ('reason' in query.filters) {
    checkException(query.filters);
  } else {
    if (query.filters.length === 0) {
      throw new Error('Supply filter dimensions or explain why the table has none.');
    }

    if (new Set(query.filters.map((group) => group.id)).size !== query.filters.length) {
      throw new Error('Each table filter must have a unique ID.');
    }
  }

  const filterDefs = 'reason' in query.filters ? [] : query.filters;
  const isSearchEnabled =
    searchSpec === undefined ||
    searchSpec === true ||
    (typeof searchSpec === 'object' && searchSpec !== null && !('reason' in searchSpec));
  const searchConfig =
    typeof searchSpec === 'object' && searchSpec !== null && !('reason' in searchSpec) ? searchSpec : undefined;

  const search: CollectionSearch | undefined = isSearchEnabled
    ? {
        value: query.value.search,
        ...(searchConfig?.label !== undefined && { label: searchConfig.label }),
        ...(searchConfig?.placeholder !== undefined && { placeholder: searchConfig.placeholder }),
        onChange(nextValue: string, details: CollectionSearchDetails) {
          query.onQueryChange(
            { ...query.value, search: nextValue, page: 1, offset: 0 },
            { kind: 'search', history: getQueryHistoryMode('search', details.reason), reason: details.reason },
          );
        },
        onSubmit(nextValue: string, details: CollectionSubmitDetails) {
          query.onQueryChange(
            { ...query.value, search: nextValue, page: 1, offset: 0 },
            { kind: 'submit', history: 'push', reason: details.reason },
          );
        },
      }
    : undefined;

  const filters: ReadonlyArray<CollectionFilter> = filterDefs.map((group) => {
    const defaultValue = group.defaultValue ?? '';
    const value = query.value.filters[group.id] ?? defaultValue;

    return {
      id: group.id,
      label: group.label,
      ...(group.icon !== undefined && { icon: group.icon }),
      value,
      defaultValue,
      options: group.options,
      onChange(nextValue: string, details: CollectionFilterDetails) {
        const nextFilters = { ...query.value.filters, [group.id]: nextValue } as Filters;

        query.onQueryChange(
          { ...query.value, filters: nextFilters, page: 1, offset: 0 },
          { kind: 'filter', history: 'push', filterId: group.id, reason: details.reason },
        );
      },
    };
  });

  function onSortChange(nextSort: DataTableSort | undefined, details: DataTableSortDetails): void {
    const nextState: CollectionQueryState<Filters> =
      nextSort === undefined
        ? { search: query.value.search, filters: query.value.filters, page: 1, offset: 0 }
        : { ...query.value, sort: nextSort, page: 1, offset: 0 };

    query.onQueryChange(nextState, { kind: 'sort', history: 'push', reason: details.reason });
  }

  const declaredFilterIds = new Set<string>(filterDefs.map((group) => group.id));

  function onClearAll(): void {
    const resetFilters: Record<string, string> = {};

    for (const key of Object.keys(query.value.filters)) {
      resetFilters[key] = '';
    }

    for (const group of filterDefs) {
      resetFilters[group.id] = group.defaultValue ?? '';
    }

    query.onQueryChange(
      { ...query.value, search: '', filters: resetFilters as Filters, page: 1, offset: 0 },
      { kind: 'clear-all', history: 'push', reason: 'clear-all' },
    );

    for (const chip of query.chips ?? []) {
      chip.onRemove(makeClearAllDetails('remove-press'));
    }
  }

  const hasExternalFilters = (query.chips?.length ?? 0) > 0;
  const hasUndeclaredActiveFilter = Object.entries(query.value.filters).some(
    ([key, value]) => !declaredFilterIds.has(key) && value.length > 0,
  );

  return {
    search,
    filters,
    ...(query.chips !== undefined && { chips: query.chips }),
    sort: query.value.sort,
    onSortChange,
    onClearAll,
    isFiltered:
      Boolean(search?.value.trim()) ||
      filters.some((filter) => filter.value !== filter.defaultValue) ||
      hasUndeclaredActiveFilter ||
      hasExternalFilters,
  };
}

type ClearAllDetails<Reason extends string> = {
  readonly reason: Reason;
  readonly source: 'programmatic';
  readonly cancel: () => void;
  readonly canceled: boolean;
};

function makeClearAllDetails<Reason extends string>(reason: Reason): ClearAllDetails<Reason> {
  return { reason, source: 'programmatic', cancel: () => {}, canceled: false };
}

export type ClearAllExecutionInput = {
  readonly onClearAll?: (() => void) | undefined;
  readonly filters: ReadonlyArray<{
    readonly value: string;
    readonly defaultValue: string;
    readonly onChange: (value: string, details: ClearAllDetails<'remove-press'>) => void;
  }>;
  readonly chips?:
    | ReadonlyArray<{ readonly id: string; readonly onRemove: (details: ClearAllDetails<'remove-press'>) => void }>
    | undefined;
  readonly search?:
    | { readonly value: string; readonly onChange: (value: string, details: ClearAllDetails<'clear-press'>) => void }
    | undefined;
};

/**
 * Executes a clear-all gesture. When `onClearAll` is supplied (via atomic mode or controlled `onClearAll`), fires that
 * single atomic callback instead of sequentially firing per-filter and search callbacks that can clobber stale closures.
 */
export function executeClearAll(input: ClearAllExecutionInput): void {
  if (input.onClearAll !== undefined) {
    input.onClearAll();

    return;
  }

  for (const group of input.filters) {
    if (group.value !== group.defaultValue) {
      group.onChange(group.defaultValue, makeClearAllDetails('remove-press'));
    }
  }

  for (const chip of input.chips ?? []) {
    chip.onRemove(makeClearAllDetails('remove-press'));
  }

  if (input.search !== undefined && input.search.value.length > 0) {
    input.search.onChange('', makeClearAllDetails('clear-press'));
  }
}
