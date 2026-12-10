import type { ReactNode } from 'react';
import { tableCellAlign } from './table-cell-align.ts';

export type DataTableColumnRole = 'primary' | 'text' | 'status' | 'number' | 'timestamp' | 'actions';

export type ColumnGeometry = {
  readonly minimumWidth: number;
  readonly isFlexible: boolean;
  readonly shouldTruncate: boolean;
};

const HEADER_CHAR_WIDTH_PX = 7.5;
const HEADER_CHROME_PX = 36;
const HEADER_SORT_ICON_PX = 24;
const COMPACT_NUMERIC_MIN_WIDTH = 56;
const COMPACT_NUMERIC_LABEL_MAX_CHARS = 2;

export const columnGeometry = {
  primary: { minimumWidth: 240, isFlexible: true, shouldTruncate: true },
  text: { minimumWidth: 160, isFlexible: false, shouldTruncate: true },
  status: { minimumWidth: 128, isFlexible: false, shouldTruncate: false },
  number: { minimumWidth: 88, isFlexible: false, shouldTruncate: false },
  timestamp: { minimumWidth: 148, isFlexible: false, shouldTruncate: false },
  actions: { minimumWidth: 96, isFlexible: false, shouldTruncate: false },
} satisfies Record<DataTableColumnRole, ColumnGeometry>;

const COMPACT_INTRINSIC_ROLES: ReadonlySet<DataTableColumnRole> = new Set(['number', 'status', 'timestamp', 'actions']);

export type DataTableColumnLayout = {
  readonly id: string;
  readonly label: string;
  readonly role: DataTableColumnRole;
  readonly width?: number;
  readonly isSecondary?: boolean;
  /** Match rich cell geometry on the first read, such as a label with a second line. */
  readonly placeholder?: ReactNode;
};

export function isCompactIntrinsicRole(role: DataTableColumnRole): boolean {
  return COMPACT_INTRINSIC_ROLES.has(role);
}

/** Computes a header-fitting minimum column width in pixels for fixed/virtualized tables. */
export function computeColumnMinimumWidth(
  column: Pick<DataTableColumnLayout, 'label' | 'role' | 'width'> & { readonly canSort?: boolean | undefined },
): number {
  if (column.width !== undefined) {
    return column.width;
  }

  const trimmedLabel = column.label.trim();
  const isCompactNumeric = column.role === 'number' && trimmedLabel.length <= COMPACT_NUMERIC_LABEL_MAX_CHARS;
  const roleMin = isCompactNumeric ? COMPACT_NUMERIC_MIN_WIDTH : columnGeometry[column.role].minimumWidth;
  const headerMin =
    Math.ceil(column.label.length * HEADER_CHAR_WIDTH_PX) +
    HEADER_CHROME_PX +
    (column.canSort === true ? HEADER_SORT_ICON_PX : 0);

  return Math.max(roleMin, headerMin);
}

/**
 * Returns true when a start-aligned column immediately follows an end-aligned column (accounting for hidden secondary
 * columns in compact viewports) so an extra inline-start gutter separates adjacent numbers from text.
 */
export function hasOpposingAlignGutter(
  columns: ReadonlyArray<Pick<DataTableColumnLayout, 'role' | 'isSecondary'>>,
  index: number,
  isCompact = false,
): boolean {
  const current = columns[index];

  if (current === undefined || tableCellAlign(current.role) !== 'start') {
    return false;
  }

  for (let prev = index - 1; prev >= 0; prev -= 1) {
    const candidate = columns[prev];

    if (candidate !== undefined && (!isCompact || candidate.isSecondary !== true)) {
      return tableCellAlign(candidate.role) === 'end';
    }
  }

  return false;
}

export function prepareColumns<Column extends DataTableColumnLayout & { readonly canSort?: boolean | undefined }>(
  columns: ReadonlyArray<Column>,
  isVirtualized = true,
) {
  return columns.map((column) => {
    if (!isVirtualized) {
      return column;
    }

    const geometry = columnGeometry[column.role];
    const width = column.width ?? (geometry.isFlexible ? undefined : computeColumnMinimumWidth(column));

    return { ...column, ...(width === undefined ? {} : { width }) };
  });
}

export function tableWidths(
  columns: ReadonlyArray<DataTableColumnLayout & { readonly canSort?: boolean | undefined }>,
  selectionWidth = 0,
) {
  const minimumWidth = columns.reduce((total, column) => total + computeColumnMinimumWidth(column), selectionWidth);

  const compactWidth = columns
    .filter((column) => column.isSecondary !== true)
    .reduce((total, column) => total + computeColumnMinimumWidth(column), selectionWidth);

  return { minimumWidth, compactWidth };
}
