import { useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { QueryFrameContext } from '../../foundations/src/query-frame-context.ts';
import type { CollectionFilter } from './collection-filters.tsx';
import { buildAtomicTableControls } from './query-codec.ts';
import type { AtomicTableControlsResult, AtomicTableQuery, CollectionQueryFilters } from './query-codec.ts';
import type { CollectionSearch } from './query-controls.tsx';
import type { DataTableSortDetails } from './table-results.tsx';
import { sortTableRows } from './table-sort.ts';
import type { DataTableSort, SortableColumn } from './table-sort.ts';
import type { CollectionControlsProps } from './use-collection-controls.tsx';

export type { AtomicTableControlsResult, AtomicTableQuery };

export type TableQueryException = { readonly reason: string };
type TableFilterDimensions<Dimension> = readonly [Dimension, ...Array<Dimension>] | TableQueryException;

export type TableFilterDimension<Row> = {
  readonly id: string;
  readonly label: string;
  readonly value: (row: Row) => string;
  readonly formatLabel?: (value: string) => string;
};

export type LocalTableQuery<Row> = {
  readonly mode: 'local';
  readonly search: ((row: Row) => string) | TableQueryException;
  readonly filters: TableFilterDimensions<TableFilterDimension<Row>>;
};

export type ControlledTableQuery = {
  readonly mode: 'controlled';
  /** Other active routing constraints the reader can remove from this collection. */
  readonly chips?: CollectionControlsProps['chips'];
  readonly search: CollectionSearch | TableQueryException;
  readonly filters: TableFilterDimensions<CollectionFilter>;
  /** Single atomic callback invoked on Clear All instead of firing per-filter and search callbacks sequentially. */
  readonly onClearAll?: (() => void) | undefined;
};

export type TableQuery<Row, Filters extends CollectionQueryFilters = CollectionQueryFilters> =
  | LocalTableQuery<Row>
  | ControlledTableQuery
  | AtomicTableQuery<Filters>
  | { readonly mode: 'frame' }
  | ({ readonly mode: 'static' } & TableQueryException);

type FrameCapability = true | TableQueryException;
const QueryFrame = QueryFrameContext;

export function checkTableQueryException(exception: TableQueryException) {
  if (exception.reason.trim().length === 0) {
    throw new Error('A table query exception requires a reason.');
  }
}

type QueryFrameProps = { readonly children: ReactNode } & (
  | { readonly search: FrameCapability; readonly filters: FrameCapability; readonly isFiltered?: boolean }
  | { readonly search?: never; readonly filters?: never; readonly isFiltered?: never }
);

export function TableQueryFrame({ search, filters, children, isFiltered = false }: QueryFrameProps): ReactNode {
  if (search === undefined) {
    return <QueryFrame value={undefined}>{children}</QueryFrame>;
  }

  if (search !== true) {
    checkTableQueryException(search);
  }

  if (filters !== true) {
    checkTableQueryException(filters);
  }

  return <QueryFrame value={isFiltered}>{children}</QueryFrame>;
}

function checkFilters(filters: ReadonlyArray<{ readonly id: string }> | TableQueryException) {
  if ('reason' in filters) {
    checkTableQueryException(filters);

    return;
  }

  if (filters.length === 0) {
    throw new Error('Supply filter dimensions or explain why the table has none.');
  }

  if (new Set(filters.map((group) => group.id)).size !== filters.length) {
    throw new Error('Each table filter must have a unique ID.');
  }
}

const noDimensions: ReadonlyArray<never> = [];

type LocalFilter = Omit<CollectionFilter, 'icon' | 'options'> & {
  readonly options: ReadonlyArray<{ readonly label: string; readonly value: string }>;
};

export type LocalTableQueryOptions<Row> = {
  readonly columns?: ReadonlyArray<SortableColumn<Row>> | undefined;
  readonly sort?: DataTableSort | undefined;
  readonly defaultSort?: DataTableSort | undefined;
  readonly onSortChange?: ((sort: DataTableSort | undefined, details: DataTableSortDetails) => void) | undefined;
};

type LocalResult<Row, Search> = {
  readonly rows: ReadonlyArray<Row>;
  readonly search: Search;
  readonly filters: ReadonlyArray<LocalFilter>;
  readonly isFiltered: boolean;
  readonly sort: DataTableSort | undefined;
  readonly onSortChange: (sort: DataTableSort | undefined, details: DataTableSortDetails) => void;
  readonly onClearAll: () => void;
};

export function useLocalTableQuery<Row>(
  rows: ReadonlyArray<Row>,
  query: LocalTableQuery<Row> & { readonly search: (row: Row) => string },
  options?: LocalTableQueryOptions<Row>,
): LocalResult<Row, CollectionSearch>;
export function useLocalTableQuery<Row>(
  rows: ReadonlyArray<Row>,
  query: LocalTableQuery<Row>,
  options?: LocalTableQueryOptions<Row>,
): LocalResult<Row, CollectionSearch | undefined>;
export function useLocalTableQuery<Row>(
  rows: ReadonlyArray<Row>,
  query: LocalTableQuery<Row>,
  options?: LocalTableQueryOptions<Row>,
): LocalResult<Row, CollectionSearch | undefined> {
  const [text, setText] = useState('');
  const [choices, setChoices] = useState<ReadonlyMap<string, string>>(new Map());
  const [localSort, setLocalSort] = useState<DataTableSort | undefined>(options?.defaultSort);
  const searchText = typeof query.search === 'function' ? query.search : undefined;

  if (typeof query.search !== 'function') {
    checkTableQueryException(query.search);
  }

  checkFilters(query.filters);

  const dimensions = 'reason' in query.filters ? noDimensions : query.filters;
  const search = searchText === undefined ? undefined : { value: text, onChange: setText };
  const needle = text.trim().toLowerCase();
  const effectiveSort = options?.onSortChange !== undefined ? options.sort : (options?.sort ?? localSort);
  const columns = options?.columns;

  const onSortChange = (nextSort: DataTableSort | undefined, details: DataTableSortDetails): void => {
    if (options?.onSortChange !== undefined) {
      options.onSortChange(nextSort, details);

      return;
    }

    setLocalSort(nextSort);
  };

  const onClearAll = (): void => {
    setText('');
    setChoices(new Map());
  };

  const filters = useMemo(
    () =>
      dimensions.map((dimension): LocalFilter => {
        const values = new Set(rows.map(dimension.value));
        const selected = choices.get(dimension.id);

        if (selected !== undefined) {
          values.add(selected);
        }

        const filterOptions = Array.from(values, (value) => ({
          value: `value:${value}`,
          label: dimension.formatLabel?.(value) ?? (value === '' ? 'Unspecified' : value),
        }));

        return {
          id: dimension.id,
          label: dimension.label,
          options: [{ value: '', label: 'All' }, ...filterOptions],
          defaultValue: '',
          value: selected === undefined ? '' : `value:${selected}`,
          onChange(next) {
            setChoices((previous) => {
              const updated = new Map(previous);

              if (next === '') {
                updated.delete(dimension.id);
              } else {
                updated.set(dimension.id, next.slice('value:'.length));
              }

              return updated;
            });
          },
        };
      }),
    [dimensions, choices, rows],
  );

  const hasSearch = needle !== '' && searchText !== undefined;
  const hasFilters = filters.some((filter) => filter.value !== filter.defaultValue);

  const filteredRows =
    hasSearch || hasFilters
      ? rows.filter((row) => {
          if (hasSearch && !searchText(row).toLowerCase().includes(needle)) {
            return false;
          }

          return dimensions.every(
            (dimension) => !choices.has(dimension.id) || dimension.value(row) === choices.get(dimension.id),
          );
        })
      : rows;

  const visibleRows = useMemo(
    () => (columns === undefined ? filteredRows : sortTableRows(filteredRows, columns, effectiveSort)),
    [filteredRows, columns, effectiveSort],
  );

  return {
    rows: visibleRows,
    search,
    filters,
    isFiltered: hasSearch || hasFilters,
    sort: effectiveSort,
    onSortChange,
    onClearAll,
  };
}

export function useFrameTableQuery(): boolean {
  const isFiltered = useContext(QueryFrame);

  if (isFiltered === undefined) {
    throw new Error('A frame-owned table requires its enclosing collection to supply TableQueryFrame.');
  }

  return isFiltered;
}

export function controlledTableControls(query: ControlledTableQuery) {
  if ('reason' in query.search) {
    checkTableQueryException(query.search);
  }

  checkFilters(query.filters);

  const search = 'reason' in query.search ? undefined : query.search;
  const filters = 'reason' in query.filters ? [] : query.filters;
  const hasExternalFilters = (query.chips?.length ?? 0) > 0;

  return {
    search,
    filters,
    ...(query.chips !== undefined && { chips: query.chips }),
    ...(query.onClearAll !== undefined && { onClearAll: query.onClearAll }),
    isFiltered:
      Boolean(search?.value.trim()) ||
      filters.some((filter) => filter.value !== filter.defaultValue) ||
      hasExternalFilters,
  };
}

export function atomicTableControls<Filters extends CollectionQueryFilters>(
  query: AtomicTableQuery<Filters>,
): AtomicTableControlsResult {
  return buildAtomicTableControls(query);
}
