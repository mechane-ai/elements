import type { ReactNode } from 'react';
import type { DataTableColumnLayout, DataTableColumnRole } from './data-table-geometry.ts';

export type TableSortValue = number | string | null | undefined;

declare const TABLE_COLUMN_BRAND: unique symbol;

/** Full internal column definition stored in the module-private `WeakMap`. */
export type InternalTableColumn<Row> = DataTableColumnLayout & {
  readonly cell: (row: Row) => ReactNode;
  readonly shouldTruncate?: boolean;
  readonly canSort?: boolean;
  readonly sortValue?: ((row: Row) => TableSortValue) | undefined;
};

/**
 * Opaque branded table column returned exclusively by `tableColumns.*` (or audited `tableColumns.unsafeCell`).
 * Exposes no public `cell` callback; the real column definition lives in a module-private `WeakMap` so spread
 * clones (`{ ...tableColumns.text(...), cell: ... }`) and hand-built objects are rejected at compile time and runtime.
 */
export type DataTableColumn<Row> = {
  readonly [TABLE_COLUMN_BRAND]: (row: Row) => Row;
  readonly id: string;
  readonly label: string;
  readonly canSort?: boolean;
};

/** Canonical alias for `DataTableColumn`. */
export type TableColumn<Row> = DataTableColumn<Row>;

export type InternalTableColumnInput<Row> = InternalTableColumn<Row>;

type ExtensionTableColumnBase<Row> = {
  readonly id: string;
  readonly label: string;
  readonly role: DataTableColumnRole;
  readonly cell: (row: Row) => ReactNode;
  readonly width?: number | undefined;
  readonly minimumWidth?: number | undefined;
  readonly isSecondary?: boolean | undefined;
  readonly shouldTruncate?: boolean | undefined;
  readonly placeholder?: ReactNode;
};

/** Input specification for a custom extension table column registered via `defineTableColumn`. */
export type ExtensionTableColumnSpec<Row> =
  | (ExtensionTableColumnBase<Row> & { readonly canSort: true; readonly sortValue: (row: Row) => TableSortValue })
  | (ExtensionTableColumnBase<Row> & {
      readonly canSort?: false | undefined;
      readonly sortValue?: ((row: Row) => TableSortValue) | undefined;
    });

const VALID_COLUMN_ROLES: ReadonlySet<string> = new Set([
  'primary',
  'text',
  'status',
  'number',
  'timestamp',
  'actions',
]);

const TABLE_COLUMN_REGISTRY = new WeakMap<object, InternalTableColumn<unknown>>();

const COLUMN_PROVENANCE_ERROR =
  'Table columns must be created with tableColumns.* factories, not cloned or hand-built.';

/** Internal helper for library-owned column builders (`tableColumns.*` and `packages/kits`). Not exported publicly. */
export function createInternalTableColumn<Row>(column: InternalTableColumnInput<Row>): DataTableColumn<Row> {
  const handle = Object.freeze({
    id: column.id,
    label: column.label,
    ...(column.canSort !== undefined && { canSort: column.canSort }),
  }) as DataTableColumn<Row>;

  TABLE_COLUMN_REGISTRY.set(handle, column as InternalTableColumn<unknown>);

  return handle;
}

/** Internal batch helper for library-owned kits building branded `DataTableColumn<Row>` arrays. */
export function createInternalTableColumns<Row>(
  columns: ReadonlyArray<InternalTableColumnInput<Row>>,
): ReadonlyArray<DataTableColumn<Row>> {
  return columns.map((column) => createInternalTableColumn(column));
}

function validatePositiveFiniteNumber(value: number | undefined, field: 'width' | 'minimumWidth'): void {
  if (value === undefined) {
    return;
  }

  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`defineTableColumn \`${field}\` must be a finite positive number.`);
  }
}

/**
 * Validates, shallow-copies, freezes, and registers a custom extension table column in the private registry so it
 * integrates directly with `DataTable` and `CollectionPage` without needing `tableColumns.unsafeCell`.
 */
export function registerExtensionTableColumn<Row>(definition: ExtensionTableColumnSpec<Row>): DataTableColumn<Row> {
  if (typeof definition !== 'object' || definition === null) {
    throw new TypeError('defineTableColumn requires a column definition object.');
  }

  if (typeof definition.id !== 'string' || definition.id.trim().length === 0) {
    throw new TypeError('defineTableColumn requires a non-empty `id` string.');
  }

  if (typeof definition.label !== 'string' || definition.label.trim().length === 0) {
    throw new TypeError('defineTableColumn requires a non-empty `label` string.');
  }

  if (typeof definition.role !== 'string' || !VALID_COLUMN_ROLES.has(definition.role)) {
    throw new TypeError(
      'defineTableColumn `role` must be one of "primary", "text", "status", "number", "timestamp", or "actions".',
    );
  }

  if (typeof definition.cell !== 'function') {
    throw new TypeError('defineTableColumn requires a `cell` renderer function.');
  }

  validatePositiveFiniteNumber(definition.width, 'width');
  validatePositiveFiniteNumber(definition.minimumWidth, 'minimumWidth');

  if (definition.canSort === true && typeof definition.sortValue !== 'function') {
    throw new TypeError('defineTableColumn requires a `sortValue` function whenever `canSort` is true.');
  }

  if (definition.sortValue !== undefined && typeof definition.sortValue !== 'function') {
    throw new TypeError('defineTableColumn `sortValue` must be a function when provided.');
  }

  const normalized: InternalTableColumn<Row> = Object.freeze({
    id: definition.id.trim(),
    label: definition.label.trim(),
    role: definition.role,
    cell: definition.cell,
    ...(definition.width !== undefined && { width: definition.width }),
    ...(definition.minimumWidth !== undefined && { minimumWidth: definition.minimumWidth }),
    ...(definition.isSecondary !== undefined && { isSecondary: definition.isSecondary }),
    ...(definition.shouldTruncate !== undefined && { shouldTruncate: definition.shouldTruncate }),
    ...(definition.placeholder !== undefined && { placeholder: definition.placeholder }),
    ...(definition.canSort !== undefined && { canSort: definition.canSort }),
    ...(definition.sortValue !== undefined && { sortValue: definition.sortValue }),
  });

  return createInternalTableColumn(normalized);
}

/** Returns `true` when `value` is a genuine factory-issued `DataTableColumn` registered in the internal `WeakMap`. */
export function isInternalTableColumn(value: unknown): value is DataTableColumn<unknown> {
  return typeof value === 'object' && value !== null && TABLE_COLUMN_REGISTRY.has(value);
}

/** Resolves the private column definition for a factory-issued `DataTableColumn`. Throws on clones or hand-built objects. */
export function resolveTableColumn<Row>(column: DataTableColumn<Row>): InternalTableColumn<Row> {
  if (typeof column !== 'object' || column === null) {
    throw new Error(COLUMN_PROVENANCE_ERROR);
  }

  const record = TABLE_COLUMN_REGISTRY.get(column);

  if (record === undefined) {
    throw new Error(COLUMN_PROVENANCE_ERROR);
  }

  return record as InternalTableColumn<Row>;
}

/** Safe lookup returning the registered internal column definition, or `undefined` if not registered. */
export function tryResolveTableColumn<Row>(column: unknown): InternalTableColumn<Row> | undefined {
  if (typeof column !== 'object' || column === null) {
    return undefined;
  }

  return TABLE_COLUMN_REGISTRY.get(column) as InternalTableColumn<Row> | undefined;
}

/** Internal helper to derive a new registered `DataTableColumn` with an updated `canSort` flag. */
export function withColumnSortable<Row>(column: DataTableColumn<Row>, canSort: boolean): DataTableColumn<Row> {
  const internal = resolveTableColumn(column);

  return createInternalTableColumn({ ...internal, canSort });
}

/** Internal helper to derive a new registered `DataTableColumn` with a default width when none was set. */
export function withColumnWidth<Row>(column: DataTableColumn<Row>, width: number): DataTableColumn<Row> {
  const internal = resolveTableColumn(column);

  if (internal.width !== undefined) {
    return column;
  }

  return createInternalTableColumn({ ...internal, width });
}
