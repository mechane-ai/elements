import { tryResolveTableColumn } from './table-column-registry.ts';
import type { DataTableColumn, TableSortValue } from './table-column-registry.ts';

export type { TableSortValue };

export type DataTableSort = { readonly columnId: string; readonly direction: 'ascending' | 'descending' };

export type SortableColumn<Row> =
  | DataTableColumn<Row>
  | {
      readonly id: string;
      readonly canSort?: boolean | undefined;
      readonly sortValue?: ((row: Row) => TableSortValue) | undefined;
    };

function isMissingSortValue(value: TableSortValue): value is null | undefined {
  if (value === null || value === undefined) {
    return true;
  }

  return typeof value === 'number' && !Number.isFinite(value);
}

/**
 * Compares two table sort values. Numbers compare numerically, strings compare via `localeCompare`, and missing, null,
 * or non-finite values always sort after present values regardless of direction.
 */
export function compareSortValues(
  left: TableSortValue,
  right: TableSortValue,
  direction: DataTableSort['direction'],
): number {
  const leftMissing = isMissingSortValue(left);
  const rightMissing = isMissingSortValue(right);

  if (leftMissing && rightMissing) {
    return 0;
  }

  if (leftMissing) {
    return 1;
  }

  if (rightMissing) {
    return -1;
  }

  const comparison =
    typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right));

  return direction === 'descending' ? -comparison : comparison;
}

/**
 * Stably sorts rows in local mode using the matching column's `sortValue` accessor. Returns the input array unchanged
 * when unsorted or when the target column has no `sortValue`.
 */
export function sortTableRows<Row>(
  rows: ReadonlyArray<Row>,
  columns: ReadonlyArray<SortableColumn<Row>>,
  sort: DataTableSort | undefined,
): ReadonlyArray<Row> {
  if (sort === undefined || rows.length <= 1) {
    return rows;
  }

  const column = columns.find((candidate) => candidate.id === sort.columnId);

  if (column === undefined) {
    return rows;
  }

  const resolved = tryResolveTableColumn<Row>(column);
  const getValue = resolved !== undefined ? resolved.sortValue : 'sortValue' in column ? column.sortValue : undefined;

  if (getValue === undefined) {
    return rows;
  }

  const decorated = rows.map((row, index) => ({ row, index, value: getValue(row) }));

  decorated.sort((left, right) => {
    const order = compareSortValues(left.value, right.value, sort.direction);

    return order !== 0 ? order : left.index - right.index;
  });

  return decorated.map((entry) => entry.row);
}
