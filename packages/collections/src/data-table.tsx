import * as stylex from '@stylexjs/stylex';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { SkeletonText } from '../../feedback/src/skeleton.tsx';
import { CollectionToolbar } from './collection-controls.tsx';
import type { CollectionFilter } from './collection-filters.tsx';
import { createInternalTableColumn, frameStyles, tryResolveTableColumn } from './data-table-layout.tsx';
import type { DataTableColumn, DataTableColumnLayout } from './data-table-layout.tsx';
import { TableRows } from './data-table-rows.tsx';
import type { OptionalSelection, RowInteraction, TableRowsProps } from './data-table-rows.tsx';
import { tableStyles as styles } from './data-table-styles.ts';
import type { CollectionSearch } from './query-controls.tsx';
import {
  atomicTableControls,
  checkTableQueryException,
  controlledTableControls,
  TableQueryFrame,
  useFrameTableQuery,
  useLocalTableQuery,
} from './table-query.tsx';
import type { LocalTableQuery, TableQuery, TableQueryException } from './table-query.tsx';
import type { DataTableSortDetails } from './table-results.tsx';
import { sortTableRows } from './table-sort.ts';
import type { DataTableSort } from './table-sort.ts';
import { useCollectionControls } from './use-collection-controls.tsx';
import type { CollectionControlsProps } from './use-collection-controls.tsx';

export type StaticTableQuery = { readonly mode: 'static' } & TableQueryException;

export type DataTablePlaceholderColumn<Row = unknown> =
  | DataTableColumn<Row>
  | (DataTableColumnLayout & { readonly shouldTruncate?: boolean });

export type DataTablePlaceholderProps<Row = unknown> = Pick<
  DataTableProps<object>,
  'caption' | 'hideCaption' | 'hideHeaders' | 'rowSizing' | 'density' | 'window' | 'footer' | 'pagination'
> & {
  readonly columns: ReadonlyArray<DataTablePlaceholderColumn<Row>>;
  readonly rows?: number;
  readonly hasSelectionColumn?: boolean;
};

function resolvePlaceholderColumnLayout<Row>(
  column: DataTablePlaceholderColumn<Row>,
): DataTableColumnLayout & { readonly shouldTruncate?: boolean } {
  const registered = tryResolveTableColumn<Row>(column);

  if (registered !== undefined) {
    return {
      id: registered.id,
      label: registered.label,
      role: registered.role,
      ...(registered.width !== undefined && { width: registered.width }),
      ...(registered.minimumWidth !== undefined && { minimumWidth: registered.minimumWidth }),
      ...(registered.isSecondary !== undefined && { isSecondary: registered.isSecondary }),
      ...(registered.placeholder !== undefined && { placeholder: registered.placeholder }),
      ...(registered.shouldTruncate !== undefined && { shouldTruncate: registered.shouldTruncate }),
    };
  }

  if (
    typeof column !== 'object' ||
    column === null ||
    'cell' in column ||
    !('role' in column) ||
    typeof column.role !== 'string' ||
    typeof column.label !== 'string'
  ) {
    throw new Error('Table columns must be created with tableColumns.* factories, not cloned or hand-built.');
  }

  return column;
}

export function DataTablePlaceholder<Row = unknown>({
  columns,
  rows = 3,
  hideCaption = true,
  ...props
}: DataTablePlaceholderProps<Row>): ReactNode {
  const sizing = typeof props.window?.height === 'string' ? props.window.height : 'content';
  const positions = Array.from({ length: rows }, (_, index) => ({ id: String(index) }));

  const placeholders = columns.map((supplied) => {
    const { placeholder, ...column } = resolvePlaceholderColumnLayout(supplied);

    return createInternalTableColumn<{ readonly id: string }>({
      ...column,
      canSort: false,
      cell: () => placeholder ?? <SkeletonText width="60%" />,
    });
  }) as ReadonlyArray<DataTableColumn<{ readonly id: string }> & { readonly canSort?: false }>;

  return (
    <div aria-hidden inert {...stylex.props(frameStyles[sizing], styles.placeholder)}>
      <TableRows
        {...props}
        hideCaption={hideCaption}
        isPlaceholder
        rows={positions}
        getRowId={(position) => position.id}
        columns={placeholders}
        empty={null}
      />
    </div>
  );
}

/**
 * Props for a static breakdown `DataTable` (no search or filter controls). For searchable or filterable collections,
 * use `CollectionPage` or `CollectionSection` so query controls attach to the title header.
 */
export type DataTableProps<Row> = OptionalSelection<Row> &
  Pick<
    TableRowsProps<Row>,
    | 'rows'
    | 'getRowId'
    | 'caption'
    | 'empty'
    | 'filteredEmpty'
    | 'activeRowId'
    | 'focusRowId'
    | 'onRowHighlightChange'
    | 'hideCaption'
    | 'hideHeaders'
    | 'rowSizing'
    | 'density'
    | 'window'
    | 'endContent'
    | 'onEndReached'
    | 'loadMore'
    | 'footer'
    | 'pagination'
    | 'resultStatus'
  > & {
    readonly columns: ReadonlyArray<DataTableColumn<Row>>;
    readonly sort?: DataTableSort | undefined;
    readonly onSortChange?: ((sort: DataTableSort | undefined, details: DataTableSortDetails) => void) | undefined;
    readonly query: StaticTableQuery;
    readonly rowAction: RowInteraction<Row>;
    /** Opt-in to render a visible caption bar above headers (default: false; caption stays screen-reader accessible). */
    readonly showCaption?: boolean | undefined;
  };

/**
 * Full-width static breakdown table for small finite lists without search or filters. Searchable/filterable lists must
 * use `CollectionPage` or `CollectionSection`.
 */
export function DataTable<Row extends object>({
  query,
  showCaption = false,
  hideCaption,
  columns,
  rows,
  sort,
  onSortChange,
  ...table
}: DataTableProps<Row>): ReactNode {
  checkTableQueryException(query);

  const [localSort, setLocalSort] = useState<DataTableSort | undefined>(sort);
  const hasSortableColumn = columns.some((column) => column.canSort === true);
  const isLocalSort = onSortChange === undefined && hasSortableColumn;
  const activeSort = isLocalSort ? localSort : sort;
  const resolvedRows = useMemo(
    () => (isLocalSort ? sortTableRows(rows, columns, activeSort) : rows),
    [isLocalSort, rows, columns, activeSort],
  );

  const sizing = typeof table.window?.height === 'string' ? table.window.height : 'content';
  const resolvedHideCaption = showCaption ? false : (hideCaption ?? true);
  const sortBinding =
    onSortChange !== undefined
      ? { columns, sort, onSortChange }
      : isLocalSort
        ? {
            columns,
            sort: localSort,
            onSortChange: (nextSort: DataTableSort | undefined) => {
              setLocalSort(nextSort);
            },
          }
        : { columns: columns as ReadonlyArray<DataTableColumn<Row> & { readonly canSort?: false }> };

  return (
    <div data-mechane-surface="table" {...stylex.props(frameStyles[sizing])}>
      <TableQueryFrame>
        <TableRows {...table} {...sortBinding} rows={resolvedRows} hideCaption={resolvedHideCaption} />
      </TableQueryFrame>
    </div>
  );
}

/** Queried DataTable props retained for `@mechane-ai/elements/unsafe` (`UnsafeDataTable`). */
export type QueriedDataTableProps<Row> = TableRowsProps<Row> &
  (
    | {
        readonly query: TableQuery<Row>;
        readonly onEndReached?: never;
        readonly loadMore?: never;
        readonly pagination?: never;
      }
    | { readonly query: Exclude<TableQuery<Row>, LocalTableQuery<Row>> }
  );

/** Queried DataTable implementation exported only via `@mechane-ai/elements/unsafe`. */
export function QueriedDataTable<Row extends object>({ query, ...table }: QueriedDataTableProps<Row>): ReactNode {
  switch (query.mode) {
    case 'local':
      if (table.onEndReached !== undefined || table.loadMore !== undefined || table.pagination !== undefined) {
        throw new Error('Local table queries require all rows. Use a controlled or frame query for a paged source.');
      }

      return <LocalTable query={query} table={table} />;
    case 'controlled':
      return (
        <QueriedTable
          table={{ ...table, filteredEmpty: table.filteredEmpty ?? table.empty }}
          {...controlledTableControls(query)}
        />
      );
    case 'atomic': {
      const controls = atomicTableControls(query);

      return (
        <QueriedTable
          table={{
            ...table,
            sort: table.sort ?? controls.sort,
            onSortChange: table.onSortChange ?? controls.onSortChange,
            filteredEmpty: table.filteredEmpty ?? table.empty,
          }}
          search={controls.search}
          filters={controls.filters}
          {...(controls.chips !== undefined && { chips: controls.chips })}
          onClearAll={controls.onClearAll}
          isFiltered={controls.isFiltered}
        />
      );
    }
    case 'frame':
      return <FrameTable table={table} />;
    case 'static':
      checkTableQueryException(query);

      return (
        <TableQueryFrame>
          <TableRows {...table} />
        </TableQueryFrame>
      );
  }
}

function FrameTable<Row extends object>({ table }: { table: TableRowsProps<Row> }): ReactNode {
  const isFiltered = useFrameTableQuery();

  return (
    <TableQueryFrame>
      <TableRows {...table} empty={isFiltered ? (table.filteredEmpty ?? 'No matching records.') : table.empty} />
    </TableQueryFrame>
  );
}

function LocalTable<Row extends object>({
  query,
  table,
}: {
  query: LocalTableQuery<Row>;
  table: TableRowsProps<Row>;
}): ReactNode {
  const { rows, search, filters, isFiltered, sort, onSortChange, onClearAll } = useLocalTableQuery(table.rows, query, {
    columns: table.columns,
    sort: table.sort,
    onSortChange: table.onSortChange,
  });

  return (
    <QueriedTable
      table={{ ...table, rows, sort, onSortChange }}
      search={search}
      filters={filters}
      onClearAll={onClearAll}
      isFiltered={isFiltered}
    />
  );
}

function QueriedTable<Row extends object>({
  table,
  search,
  filters,
  chips,
  onClearAll,
  isFiltered,
}: {
  table: TableRowsProps<Row>;
  search: CollectionSearch | undefined;
  filters: ReadonlyArray<CollectionFilter>;
  chips?: CollectionControlsProps['chips'];
  onClearAll?: (() => void) | undefined;
  isFiltered: boolean;
}): ReactNode {
  const queryControls = useCollectionControls({
    ...(search !== undefined && { search }),
    filters,
    ...(chips !== undefined && { chips }),
    ...(onClearAll !== undefined && { onClearAll }),
    isReady: true,
    label: table.caption,
  });

  const hasControls = search !== undefined || filters.length > 0 || queryControls.chips !== false;

  return (
    <TableQueryFrame>
      <div
        {...queryControls.findRegion}
        {...stylex.props(frameStyles[typeof table.window?.height === 'string' ? table.window.height : 'content'])}
      >
        {hasControls && (
          <div data-mechane-collection-controls="">
            <CollectionToolbar label={`${table.caption} controls`} actions={queryControls.actions}>
              {queryControls.chips}
            </CollectionToolbar>
          </div>
        )}
        <TableRows {...table} empty={isFiltered ? (table.filteredEmpty ?? 'No matching records.') : table.empty} />
      </div>
    </TableQueryFrame>
  );
}
