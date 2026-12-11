import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { conditions } from '../../foundations/src/constants.stylex.ts';
import {
  columnGeometry,
  computeColumnMinimumWidth,
  hasOpposingAlignGutter,
  isCompactIntrinsicRole,
  prepareColumns,
  tableWidths,
} from './data-table-geometry.ts';
import type { DataTableColumnLayout, DataTableColumnRole } from './data-table-geometry.ts';
import { tableStyles as styles } from './data-table-styles.ts';
import { tableCellAlign, TableCellAlignContext } from './table-cell-align.ts';
import {
  createInternalTableColumn,
  createInternalTableColumns,
  isInternalTableColumn,
  resolveTableColumn,
  tryResolveTableColumn,
  withColumnSortable,
  withColumnWidth,
} from './table-column-registry.ts';
import type {
  DataTableColumn,
  InternalTableColumn,
  InternalTableColumnInput,
  TableColumn,
} from './table-column-registry.ts';

export {
  computeColumnMinimumWidth,
  createInternalTableColumn,
  createInternalTableColumns,
  hasOpposingAlignGutter,
  isCompactIntrinsicRole,
  isInternalTableColumn,
  prepareColumns,
  resolveTableColumn,
  tableWidths,
  tryResolveTableColumn,
  withColumnSortable,
  withColumnWidth,
};
export type {
  DataTableColumn,
  DataTableColumnLayout,
  DataTableColumnRole,
  InternalTableColumn,
  InternalTableColumnInput,
  TableColumn,
};

const compactTableQuery = conditions.compactTable.slice('@media '.length);
const recordTextTypes: ReadonlySet<string> = new Set(['string', 'number']);

export type TableSizing = 'content' | 'fill';
export type RowSizing = 'fixed' | 'content';
export type DataTableDensity = 'regular' | 'compact';

export const cellSizingStyles = { fixed: styles.content, content: styles.contentCell } satisfies Record<
  RowSizing,
  stylex.StyleXStyles
>;

export const columnRoleStyles = {
  primary: styles.start,
  text: styles.start,
  status: styles.start,
  number: styles.end,
  timestamp: styles.end,
  actions: styles.end,
} satisfies Record<DataTableColumnRole, stylex.StyleXStyles>;

export const frameStyles = { content: styles.content, fill: styles.fillFrame } satisfies Record<
  TableSizing,
  stylex.StyleXStyles
>;

export const viewportStyles = { content: styles.content, fill: styles.fillViewport } satisfies Record<
  TableSizing,
  stylex.StyleXStyles
>;

export function subscribeToCompactTable(onChange: () => void): () => void {
  const query = globalThis.matchMedia(compactTableQuery);

  query.addEventListener('change', onChange);

  return () => query.removeEventListener('change', onChange);
}

export function isCompactTable(): boolean {
  return globalThis.matchMedia(compactTableQuery).matches;
}

export function ColumnGroup({
  columns,
  canSelect = false,
  isVirtualized = true,
}: {
  readonly columns: ReadonlyArray<DataTableColumnLayout>;
  readonly canSelect?: boolean;
  readonly isVirtualized?: boolean;
}): ReactNode {
  return (
    <colgroup>
      {canSelect && <col {...stylex.props(styles.selection)} />}
      {columns.map((column) => (
        <col
          key={column.id}
          {...stylex.props(
            column.width !== undefined && styles.width(column.width),
            !isVirtualized &&
              column.width === undefined &&
              (column.isFlexibleTrack === true || !isCompactIntrinsicRole(column.role)
                ? styles.flexibleColumn
                : styles.compactColumn),
            column.isSecondary === true && styles.secondary,
          )}
        />
      ))}
    </colgroup>
  );
}

export function TableCellContent({
  role,
  isFixed,
  isCompact = false,
  shouldTruncate,
  children,
}: {
  readonly role: DataTableColumnRole;
  readonly isFixed: boolean;
  readonly isCompact?: boolean;
  readonly shouldTruncate: boolean | undefined;
  readonly children: ReactNode;
}): ReactNode {
  const geometry = columnGeometry[role];
  const align = tableCellAlign(role);
  const shouldTruncateByDefault = isFixed && geometry.shouldTruncate;
  const shouldTruncateString = typeof children === 'string' && (shouldTruncate ?? shouldTruncateByDefault);
  const isTruncated = shouldTruncate === true || shouldTruncateString;

  return (
    <TableCellAlignContext value={align}>
      <span
        {...stylex.props(
          styles.cellViewport,
          isCompact && styles.cellViewportCompact,
          !isFixed && styles.contentViewport,
        )}
      >
        <span
          data-record-text={recordTextTypes.has(typeof children) || undefined}
          title={typeof children === 'string' ? children : undefined}
          {...stylex.props(
            styles.cellContent,
            isFixed && (isCompact ? styles.fixedContentCompact : styles.fixedContent),
            isFixed && !geometry.shouldTruncate && styles.readable,
            isTruncated && styles.truncated,
          )}
        >
          {children}
        </span>
      </span>
    </TableCellAlignContext>
  );
}
