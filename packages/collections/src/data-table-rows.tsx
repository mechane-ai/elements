import * as stylex from '@stylexjs/stylex';
import { createColumnHelper, tableFeatures, useTable } from '@tanstack/react-table';
import { Button as ButtonPrimitive } from '@ui-sdk/react/button';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { Checkbox } from '../../forms/src/index.ts';
import { accessibility } from '../../foundations/src/accessibility.ts';
import { tableGeometry } from '../../foundations/src/constants.stylex.ts';
import { useRowWindow } from '../../foundations/src/use-row-window.ts';
import { useScrollTabIndex } from '../../foundations/src/use-scroll-tab-index.ts';
import { CollectionPagination } from './collection-controls.tsx';
import type { CollectionPaginationProps } from './collection-controls.tsx';
import { CollectionEnd } from './collection-scroll.tsx';
import type { CollectionEndProps } from './collection-scroll.tsx';
import {
  cellSizingStyles,
  ColumnGroup,
  columnRoleStyles,
  frameStyles,
  hasOpposingAlignGutter,
  isCompactIntrinsicRole,
  isCompactTable,
  prepareColumns,
  resolveTableColumn,
  subscribeToCompactTable,
  TableCellContent,
  tableWidths,
  viewportStyles,
} from './data-table-layout.tsx';
import type { DataTableColumn, DataTableDensity, RowSizing } from './data-table-layout.tsx';
import { COMPACT_ROW_HEIGHT, selectionColumnWidth, tableStyles as styles } from './data-table-styles.ts';
import { isRowActionAvailable, RowTrigger } from './data-table-trigger.tsx';
import type { DataTableRowAction } from './data-table-trigger.tsx';
import type { SelectionScope } from './selection.ts';
import { tableCellAlign } from './table-cell-align.ts';
import { useTableResults } from './table-results.tsx';
import type {
  DataTableSelectionDetails,
  DataTableSort,
  DataTableSortDetails,
  TableResultOptions,
  TableResultsApi,
  TableResultStatus,
} from './table-results.tsx';
import { TableRowAnchor } from './table-row-anchor.ts';
import { useEndReached } from './use-end-reached.ts';

const features = tableFeatures({});

const sortIcons = { ascending: ArrowUp, descending: ArrowDown, none: ArrowUpDown };

export type DataTableWindow = { readonly height: number | 'fill'; readonly estimatedRowHeight?: number };

export type StaticRowAction =
  | { readonly kind: 'static'; readonly reason: string }
  | { readonly mode: 'static'; readonly reason: string };
export type RowInteraction<Row> = DataTableRowAction<Row> | StaticRowAction;

function isStaticRowAction<Row>(action: RowInteraction<Row> | undefined): action is StaticRowAction {
  return (
    action !== undefined &&
    (('kind' in action && action.kind === 'static') || ('mode' in action && action.mode === 'static'))
  );
}

function checkRowActionException(action: StaticRowAction): void {
  if (action.reason.trim().length === 0) {
    throw new Error('A static table rowAction requires a non-empty reason.');
  }
}

export type SortProperties<Row> =
  | {
      readonly columns: ReadonlyArray<DataTableColumn<Row>>;
      readonly sort: DataTableSort | undefined;
      readonly onSortChange: (sort: DataTableSort | undefined, details: DataTableSortDetails) => void;
    }
  | {
      readonly columns: ReadonlyArray<DataTableColumn<Row> & { readonly canSort?: false }>;
      readonly sort?: never;
      readonly onSortChange?: never;
    };

type SelectionProperties<Row> = {
  readonly selectedIds: ReadonlySet<string>;
  readonly onSelectionChange: (selectedIds: ReadonlySet<string>, details: DataTableSelectionDetails) => void;
  readonly selectionLabel: (row: Row) => string;
  /** Active selection scope: `'page'` (default) or `'all-matching'`. */
  readonly selectionScope?: SelectionScope | undefined;
  readonly onSelectionScopeChange?: ((scope: SelectionScope) => void) | undefined;
  readonly totalMatchingCount?: number | undefined;
};

export type OptionalSelection<Row> =
  | SelectionProperties<Row>
  | {
      readonly selectedIds?: never;
      readonly onSelectionChange?: never;
      readonly selectionLabel?: never;
      readonly selectionScope?: never;
      readonly onSelectionScopeChange?: never;
      readonly totalMatchingCount?: never;
    };

type ReportedRowHighlight = { readonly id: string | undefined };

/** The row keyboard focus is on or was last on. The rows' one Tab stop stays there after focus leaves. */
type RowFocus = { readonly id: string; readonly isWithin: boolean };

export type TableRowsProps<Row> = SortProperties<Row> &
  OptionalSelection<Row> & {
    readonly rows: ReadonlyArray<Row>;
    readonly getRowId: (row: Row) => string;
    readonly caption: string;
    readonly empty: ReactNode;
    readonly filteredEmpty?: ReactNode;
    readonly rowAction?: RowInteraction<Row> | undefined;
    readonly activeRowId?: string | undefined;
    readonly focusRowId?: string | undefined;
    readonly onRowHighlightChange?: ((rowId: string | undefined) => void) | undefined;
    readonly hideCaption?: boolean;
    readonly hideHeaders?: boolean;
    readonly rowSizing?: RowSizing;
    readonly density?: DataTableDensity | undefined;
    readonly window?: DataTableWindow;
    readonly endContent?: ReactNode;
    readonly onEndReached?: () => void;
    readonly loadMore?: CollectionEndProps | undefined;
    readonly footer?: ReactNode;
    readonly pagination?: CollectionPaginationProps;
    readonly resultStatus?: TableResultStatus;
  };

/** Reports the row a mouse or the keyboard points at, once per change and after the render that changed it. */
function useRowHighlight(
  highlightedId: string | undefined,
  onRowHighlightChange: ((rowId: string | undefined) => void) | undefined,
): void {
  const reportedHighlight = useRef<ReportedRowHighlight | undefined>(undefined);

  useEffect(() => {
    if (onRowHighlightChange === undefined) {
      reportedHighlight.current = undefined;

      return;
    }

    if (reportedHighlight.current !== undefined && reportedHighlight.current.id === highlightedId) {
      return;
    }

    const delivery = { isCurrent: true };

    queueMicrotask(() => {
      if (!delivery.isCurrent) {
        return;
      }

      reportedHighlight.current = { id: highlightedId };

      onRowHighlightChange(highlightedId);
    });

    return () => {
      delivery.isCurrent = false;
    };
  }, [highlightedId, onRowHighlightChange]);
}

export function TableRows<Row extends object>({
  rows,
  columns: suppliedColumns,
  getRowId,
  caption,
  empty,
  sort,
  onSortChange,
  selectedIds,
  onSelectionChange,
  selectionLabel,
  selectionScope = 'page',
  rowAction,
  activeRowId,
  focusRowId,
  onRowHighlightChange,
  hideCaption = true,
  hideHeaders = false,
  rowSizing = 'fixed',
  density = 'regular',
  window,
  endContent,
  onEndReached,
  loadMore,
  footer,
  pagination,
  resultStatus = 'ready',
  isPlaceholder = false,
  hasSelectionColumn = selectedIds !== undefined,
}: TableRowsProps<Row> & { isPlaceholder?: boolean; hasSelectionColumn?: boolean }): ReactNode {
  const isVirtualized = window !== undefined;
  const isCompact = useSyncExternalStore(subscribeToCompactTable, isCompactTable, () => false);
  const resolvedColumns = useMemo(() => suppliedColumns.map((column) => resolveTableColumn(column)), [suppliedColumns]);
  const columns = useMemo(
    () => prepareColumns(resolvedColumns, isVirtualized, isCompact),
    [resolvedColumns, isVirtualized, isCompact],
  );

  const model = useMemo(() => {
    const helper = createColumnHelper<typeof features, Row>();

    return helper.columns(columns.map((column) => helper.display({ id: column.id, header: column.label })));
  }, [columns]);

  const table = useTable({ features, columns: model, data: rows, getRowId });
  const scroll = useScrollTabIndex<HTMLDivElement>();
  const viewport = scroll.viewport;
  const endElement = useRef<HTMLDivElement>(null);
  const captionElement = useRef<HTMLTableCaptionElement>(null);
  const headerElement = useRef<HTMLTableSectionElement>(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [focus, setFocus] = useState<RowFocus>();
  const [hoveredId, setHoveredId] = useState<string>();
  const restoredFocusId = useRef<string | undefined>(undefined);
  const pendingOpenId = useRef<string | undefined>(undefined);
  const rowIds = useMemo(() => rows.map(getRowId), [rows, getRowId]);
  const tabStopIndex = focus === undefined ? -1 : rowIds.indexOf(focus.id);
  const focusedIndex = focus?.isWithin === true ? tabStopIndex : -1;
  const validFocusedId = focusedIndex === -1 ? undefined : focus?.id;
  const primaryColumnIndex = columns.findIndex((column) => column.role === 'primary' && column.isSecondary !== true);

  const actionColumnIndex =
    primaryColumnIndex === -1 ? columns.findIndex((column) => column.isSecondary !== true) : primaryColumnIndex;

  if (isStaticRowAction(rowAction)) {
    checkRowActionException(rowAction);
  }

  const activeRowAction = isStaticRowAction(rowAction) ? undefined : rowAction;
  const sizing = typeof window?.height === 'string' ? window.height : 'content';
  const actionableRows = useMemo(
    () => rows.map((row) => isRowActionAvailable(activeRowAction, row)),
    [rows, activeRowAction],
  );
  const firstActionableIndex = actionableRows.indexOf(true);
  const isActionable = firstActionableIndex !== -1;
  const rovingTabStopIndex =
    tabStopIndex !== -1 && actionableRows[tabStopIndex] === true ? tabStopIndex : Math.max(0, firstActionableIndex);

  const resolvedOnEndReached =
    loadMore !== undefined
      ? loadMore.status === 'ready' && resultStatus !== 'pending'
        ? loadMore.onLoadMore
        : undefined
      : onEndReached;
  const resolvedEndContent =
    loadMore !== undefined ? (
      loadMore.status === 'complete' && loadMore.message === undefined ? undefined : (
        <CollectionEnd {...loadMore} />
      )
    ) : (
      endContent
    );

  useEndReached({
    end: endElement,
    onEndReached: window === undefined ? resolvedOnEndReached : undefined,
    content: rows.length,
  });

  useEffect(() => {
    const captionNode = captionElement.current;
    const header = headerElement.current;

    if (window === undefined || captionNode === null || header === null) {
      return;
    }

    const observer = new ResizeObserver(() => setHeaderHeight(captionNode.offsetHeight + header.offsetHeight));

    observer.observe(captionNode);
    observer.observe(header);

    return () => observer.disconnect();
  }, [window, hideCaption, hideHeaders]);

  const isCompactDensity = density === 'compact';
  const defaultRowHeight = isCompactDensity ? COMPACT_ROW_HEIGHT : tableGeometry.rowHeight;
  const rowWindow = useRowWindow({
    isEnabled: window !== undefined,
    viewport,
    count: rows.length,
    keyOf: (index) => rowIds[index] ?? String(index),
    estimate: rowSizing === 'fixed' ? defaultRowHeight : (window?.estimatedRowHeight ?? defaultRowHeight),
    margin: headerHeight,
    // The Tab stop's row, and the focused row with its neighbors, stay rendered so Tab continues from them.
    keep: () => [rovingTabStopIndex, focusedIndex - 1, focusedIndex, focusedIndex + 1],
    onEnd: resolvedOnEndReached,
  });

  const emptyWindowEndRef = useRef(resolvedOnEndReached);
  emptyWindowEndRef.current = resolvedOnEndReached;
  const hasEndReached = resolvedOnEndReached !== undefined;

  // The window reports its end once per row count, and an empty window has no last row to reach.
  useEffect(() => {
    if (window !== undefined && rows.length === 0 && hasEndReached) {
      emptyWindowEndRef.current?.();
    }
  }, [window, rows.length, hasEndReached]);

  function findTrigger(id: string): HTMLElement | null {
    return viewport.current?.querySelector(`[data-row-id="${CSS.escape(id)}"] [data-row-action]`) ?? null;
  }

  const sortable = useMemo(
    () =>
      onSortChange === undefined
        ? []
        : columns.filter((column) => column.canSort === true).map(({ id, label }) => ({ id, label })),
    [columns, onSortChange],
  );

  const selected = useMemo(() => (selectedIds === undefined ? null : Array.from(selectedIds)), [selectedIds]);

  const resultOptions: TableResultOptions = {
    status: resultStatus,
    sort: sort ?? null,
    onSortChange: onSortChange === undefined ? undefined : (next, details) => onSortChange(next ?? undefined, details),
    sortable,
    selected,
    onSelectedChange:
      onSelectionChange === undefined ? undefined : (next, details) => onSelectionChange(new Set(next), details),
    pagination,
    rowIds,
    rowLabel: (index) => {
      const row = rows[index];

      return row === undefined ? undefined : (activeRowAction?.label?.(row) ?? selectionLabel?.(row));
    },
    isActionable,
    isRowActionable: (index) => actionableRows[index] === true,
    reveal: (index) => {
      if (window !== undefined) {
        rowWindow.scrollToIndex(index);
      }
    },
    onOpen: (index) => {
      const id = rowIds[index];
      const trigger = id === undefined ? null : findTrigger(id);

      if (trigger !== null) {
        trigger.click();

        return;
      }

      // A row the window has not rendered is pressed once the scroll has rendered it.
      pendingOpenId.current = id;

      rowWindow.scrollToIndex(index);
    },
    isPlaceholder,
  };

  useLayoutEffect(() => {
    const id = pendingOpenId.current;

    if (id === undefined) {
      return;
    }

    pendingOpenId.current = undefined;

    findTrigger(id)?.click();
  });

  const rowModel = table.getRowModel();
  const rendered =
    window === undefined
      ? rowModel.rows.map((row) => ({ row, windowIndex: undefined, spacerHeight: 0 }))
      : rowWindow.items.flatMap((item, position, items) => {
          // The window refreshes after commit. Keep its rows mounted by ID and measure them at its own indexes.
          const row = rowModel.rowsById[item.key];
          const previous = items[position - 1];

          if (row === undefined) {
            return [];
          }

          const previousEnd = previous === undefined ? 0 : previous.start + previous.size;

          return [{ row, windowIndex: item.index, spacerHeight: item.start - previousEnd }];
        });

  const validHoveredId = rendered.some(({ row }) => row.id === hoveredId) ? hoveredId : undefined;

  if (hoveredId !== undefined && validHoveredId === undefined) {
    setHoveredId(undefined);
  }

  useRowHighlight(validHoveredId ?? validFocusedId, onRowHighlightChange);

  const visibleColumnCount = columns.filter((column) => !isCompact || column.isSecondary !== true).length;
  const columnCount = visibleColumnCount + (hasSelectionColumn ? 1 : 0);
  const selectionWidth = hasSelectionColumn ? selectionColumnWidth : 0;
  const showFooter = footer !== undefined && footer !== null && typeof footer !== 'boolean';
  const hasFooter = showFooter || pagination !== undefined;
  const { minimumWidth, compactWidth } = tableWidths(columns, selectionWidth);
  const lastItem = rowWindow.items.at(-1);
  const trailingSpace = rowWindow.size - (lastItem === undefined ? 0 : lastItem.start + lastItem.size);
  const selectedCount = selectedIds === undefined ? 0 : rowIds.filter((id) => selectedIds.has(id)).length;
  const isEverySelected = rowIds.length > 0 && selectedCount === rowIds.length;
  const isPartlySelected = selectedCount > 0 && !isEverySelected;

  function content(results: TableResultsApi): ReactNode {
    return (
      <>
        <caption
          ref={captionElement}
          aria-label={caption}
          data-mechane-sr-only={hideCaption ? '' : undefined}
          {...stylex.props(styles.caption, hideCaption && accessibility.hidden)}
        >
          {caption}
        </caption>
        <ColumnGroup columns={columns} canSelect={hasSelectionColumn} isVirtualized={isVirtualized} />
        <thead ref={headerElement} {...stylex.props(hideHeaders && accessibility.hidden)}>
          <tr>
            {hasSelectionColumn && (
              <th scope="col" aria-label="Select" {...stylex.props(styles.header, styles.selection, styles.rowControl)}>
                {!isPlaceholder && (
                  <Checkbox.Root
                    aria-label={selectionScope === 'all-matching' ? 'Select all matching' : 'Select this page'}
                    title={selectionScope === 'all-matching' ? 'Select all matching' : 'Select this page'}
                    checked={isEverySelected}
                    indeterminate={isPartlySelected}
                    disabled={rowIds.length === 0}
                    onCheckedChange={(_, details) => results.toggleAll(details.event)}
                  >
                    <Checkbox.Indicator />
                  </Checkbox.Root>
                )}
              </th>
            )}
            {columns.map((column, columnIndex) => {
              const direction = sort?.columnId === column.id ? sort.direction : undefined;
              const SortIcon = sortIcons[direction ?? 'none'];
              const hasGutter = hasOpposingAlignGutter(columns, columnIndex, isCompact);

              return (
                <th
                  key={column.id}
                  scope="col"
                  title={column.label}
                  aria-sort={direction}
                  {...stylex.props(
                    styles.header,
                    columnRoleStyles[column.role],
                    hasGutter && styles.opposingGutter,
                    column.width !== undefined && styles.width(column.width),
                    !isVirtualized &&
                      column.width === undefined &&
                      (isCompactIntrinsicRole(column.role)
                        ? styles.compactColumn
                        : [
                            styles.flexibleColumn,
                            column.role === 'primary' ? styles.flexiblePrimaryHeader : styles.flexibleTextHeader,
                          ]),
                    column.isSecondary === true && styles.secondary,
                  )}
                >
                  {column.canSort === true && onSortChange !== undefined ? (
                    <ButtonPrimitive
                      type="button"
                      aria-label={`Sort ${caption} by ${column.label}`}
                      {...stylex.props(styles.sort)}
                      onClick={(event) => results.toggleSort(column.id, event.nativeEvent)}
                    >
                      <span {...stylex.props(styles.headerLabel)}>{column.label}</span>
                      <SortIcon size={14} aria-hidden="true" {...stylex.props(styles.sortIcon)} />
                    </ButtonPrimitive>
                  ) : (
                    <span {...stylex.props(styles.headerLabel)}>{column.label}</span>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody
          onPointerLeave={() => setHoveredId(undefined)}
          onKeyDownCapture={() => setHoveredId(undefined)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              setFocus((current) => (current === undefined ? undefined : { id: current.id, isWithin: false }));
            }
          }}
        >
          {rendered.map(({ row, windowIndex, spacerHeight }) => {
            const { index } = row;
            const rowIsActionable = actionableRows[index] === true;

            return (
              <Fragment key={row.id}>
                {spacerHeight > 0 && (
                  // Without the preceding row's collapsed border, the next row measures half a pixel shorter.
                  <tr aria-hidden="true" {...stylex.props(rowSizing === 'content' && styles.rowDivider)}>
                    <td colSpan={columnCount} {...stylex.props(styles.spacer(spacerHeight))} />
                  </tr>
                )}
                <tr
                  data-index={index}
                  data-row-id={row.id}
                  aria-rowindex={window === undefined ? undefined : index + 2}
                  ref={windowIndex === undefined || rowSizing === 'fixed' ? undefined : rowWindow.measure(windowIndex)}
                  onPointerMove={(event) => {
                    if (event.pointerType === 'mouse') {
                      setHoveredId(row.id);
                    }
                  }}
                  onPointerEnter={(event) => {
                    if (event.pointerType === 'mouse') {
                      setHoveredId(row.id);
                    }
                  }}
                  onPointerLeave={() => {
                    setHoveredId((current) => (current === row.id ? undefined : current));
                  }}
                  onPointerDown={(event) => {
                    if (event.pointerType !== 'mouse') {
                      setHoveredId(undefined);
                    }
                  }}
                  onFocus={() => {
                    setHoveredId(undefined);
                    setFocus({ id: row.id, isWithin: true });
                  }}
                  {...stylex.props(
                    styles.row,
                    styles.rowDivider,
                    isCompactDensity && styles.rowCompact,
                    rowIsActionable && styles.actionable,
                    (selectedIds?.has(row.id) === true || activeRowId === row.id) && styles.selected,
                  )}
                >
                  {hasSelectionColumn && (
                    <td {...stylex.props(styles.cell, styles.selection, styles.rowControl)}>
                      {selectedIds !== undefined && (
                        <Checkbox.Root
                          aria-label={selectionLabel(row.original)}
                          checked={selectedIds.has(row.id)}
                          onCheckedChange={(_, details) => results.toggleRow(row.id, details.event)}
                        >
                          <Checkbox.Indicator />
                        </Checkbox.Root>
                      )}
                    </td>
                  )}
                  {columns.map((column, columnIndex) => {
                    const hasGutter = hasOpposingAlignGutter(columns, columnIndex, isCompact);
                    const cell = (
                      <TableCellContent
                        role={column.role}
                        isFixed={rowSizing === 'fixed'}
                        isCompact={isCompactDensity}
                        shouldTruncate={column.shouldTruncate}
                      >
                        {column.cell(row.original)}
                      </TableCellContent>
                    );

                    return (
                      <td
                        key={column.id}
                        data-record-label={columnIndex === actionColumnIndex || undefined}
                        data-mechane-table-align={tableCellAlign(column.role)}
                        {...stylex.props(
                          styles.cell,
                          cellSizingStyles[rowSizing],
                          columnRoleStyles[column.role],
                          hasGutter && styles.opposingGutter,
                          column.width !== undefined && styles.width(column.width),
                          !isVirtualized &&
                            column.width === undefined &&
                            (column.isFlexibleTrack === true
                              ? styles.flexibleColumn
                              : isCompactIntrinsicRole(column.role)
                                ? styles.compactColumn
                                : styles.flexibleCell),
                          column.isSecondary === true && styles.secondary,
                        )}
                      >
                        {rowIsActionable && activeRowAction !== undefined && columnIndex === actionColumnIndex ? (
                          <RowTrigger
                            index={index}
                            recordId={row.id}
                            row={row.original}
                            action={activeRowAction}
                            isActive={activeRowId === row.id}
                            isCompact={isCompactDensity}
                          >
                            {cell}
                          </RowTrigger>
                        ) : (
                          cell
                        )}
                      </td>
                    );
                  })}
                </tr>
              </Fragment>
            );
          })}
          {window !== undefined && trailingSpace > 0 && (
            <tr aria-hidden="true">
              <td colSpan={columnCount} {...stylex.props(styles.spacer(trailingSpace))} />
            </tr>
          )}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columnCount} {...stylex.props(styles.emptyCell)}>
                <div {...stylex.props(styles.empty)}>{empty}</div>
              </td>
            </tr>
          )}
        </tbody>
      </>
    );
  }

  const { api, element: tableElement } = useTableResults(resultOptions, (results) => ({
    'aria-label': caption,
    'aria-busy': resultStatus === 'pending' || undefined,
    'aria-rowcount': window === undefined ? undefined : Math.max(1, rows.length) + 1,
    'data-mechane-table': '',
    'data-density': density,
    ...stylex.props(
      styles.table,
      isVirtualized ? styles.fixed : styles.auto,
      isVirtualized && styles.minimumWidth(minimumWidth, compactWidth),
    ),
    'children': content(results),
  }));

  useLayoutEffect(() => {
    if (focusRowId === undefined) {
      restoredFocusId.current = undefined;

      return;
    }

    const index = rowIds.indexOf(focusRowId);

    if (restoredFocusId.current === focusRowId || index === -1) {
      return;
    }

    const targetIndex = actionableRows[index] === true ? index : firstActionableIndex;

    if (targetIndex === -1) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      if (api.focusRow(targetIndex)) {
        restoredFocusId.current = focusRowId;
      }
    });

    return () => cancelAnimationFrame(frame);
  }, [rowIds, focusRowId, isActionable, api, actionableRows, firstActionableIndex]);

  return (
    <div {...stylex.props(styles.frame, frameStyles[sizing])}>
      <div
        ref={scroll.ref}
        data-table-viewport
        role="region"
        aria-label={caption}
        tabIndex={scroll.tabIndex}
        {...stylex.props(
          styles.viewport,
          viewportStyles[sizing],
          typeof window?.height === 'number' && styles.virtual(window.height),
        )}
      >
        {tableElement}
        {focusRowId !== undefined && (
          <TableRowAnchor viewport={viewport} isVirtualized={isVirtualized} rowId={focusRowId} />
        )}
        {window !== undefined && <div aria-hidden {...stylex.props(styles.sizer(headerHeight + rowWindow.size))} />}
        <div
          ref={endElement}
          data-mechane-collection-end={loadMore?.status}
          {...stylex.props(resolvedEndContent !== undefined && styles.endContent)}
        >
          {resolvedEndContent}
        </div>
      </div>
      {hasFooter && (
        <div {...stylex.props(styles.footer)}>
          {footer}
          {pagination !== undefined && <CollectionPagination {...pagination} label={caption} />}
        </div>
      )}
    </div>
  );
}
