import type { CellRangeReason } from '@ui-sdk/core';
import type { ItemAction } from '../../../foundations/src/action.ts';

/** A row or a column of a matrix, with the identity selection and linked views use. */
export type MatrixAxisItem = {
  readonly id: string;
  /** The full name used in tooltips, inspection and exact values. */
  readonly label: string;
  /** A concise header, such as "J" for January, applied in both `values` and `strip` modes. Absent uses `label`. */
  readonly axisLabel?: string | undefined;
};

/**
 * One supplied coordinate: a measured value, a value masked by the analysis (such as a future token), or a value that
 * was not recorded. Masked and missing cells name their reason, and neither is ever drawn as zero.
 */
export type MatrixCell = {
  readonly id: string;
  readonly rowId: string;
  readonly columnId: string;
  /** Optional custom accessible description overriding the default `"row → column: value"` sentence. */
  readonly ariaLabel?: string | undefined;
} & (
  | { readonly kind: 'value'; readonly value: number }
  | { readonly kind: 'masked'; readonly reason: string }
  | { readonly kind: 'missing'; readonly reason: string }
);

/** Context passed to `Matrix` `cellAction` callbacks. */
export type MatrixCellContext<C extends MatrixCell = MatrixCell> = {
  readonly row: MatrixAxisItem;
  readonly column: MatrixAxisItem;
  readonly cell: C | undefined;
  readonly valueText: string;
};

/** A coordinate of a matrix, by its row and column identities. */
export type MatrixCoordinate = { readonly rowId: string; readonly columnId: string };

/**
 * A rectangular block of cells the reader marked for copying or comparison: from the cell it started at to the cell it
 * reaches, inclusive. It is application state, held by identity so it survives a reorder of rows or columns.
 */
export type MatrixCellRange = { readonly anchor: MatrixCoordinate; readonly end: MatrixCoordinate };

/** Why the range changed: Shift with an arrow key, a Shift press on a cell, a drag across cells, or Escape. */
export type MatrixCellRangeDetails = { readonly reason: CellRangeReason; readonly event?: Event | undefined };

/** The application's cell range and its request to change it. Without the callback, the matrix offers no range. */
export type MatrixCellRangeProps = {
  readonly cellRange?: MatrixCellRange | null | undefined;
  readonly onCellRangeChange?: ((range: MatrixCellRange | null, details: MatrixCellRangeDetails) => void) | undefined;
};

/** Whether square cells write their values, for one large matrix or many small ones. */
export type MatrixCellValuesProps = {
  /**
   * `'auto'` (default) shows cell numbers only when the matrix is small enough (<= 144 cells) and cells are wide
   * enough to render legibly without overlapping; `'shown'` always writes short values; `'hidden'` draws color only.
   * The readout and exact-value table always retain every exact value.
   */
  readonly cellValues?: 'auto' | 'shown' | 'hidden' | undefined;
};

/** Typed row, column, and cell navigation/action hooks for `Matrix`. */
export type MatrixActionProps<C extends MatrixCell = MatrixCell> = {
  readonly cellAction?: ItemAction<MatrixCellContext<C>> | undefined;
  readonly rowAction?: ItemAction<MatrixAxisItem> | undefined;
  readonly columnAction?: ItemAction<MatrixAxisItem> | undefined;
};

/** The identity a preset gives the cell at a coordinate, for `selected` and `onSelectedChange`. */
export function matrixCellId(rowId: string, columnId: string): string {
  return JSON.stringify([rowId, columnId]);
}
