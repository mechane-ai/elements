import * as stylex from '@stylexjs/stylex';
import type { MouseEvent, ReactNode } from 'react';
import type { ItemAction, SyncVoid } from '../../foundations/src/action.ts';
import { Tooltip } from '../../overlays/src/index.ts';
import { tableStyles as styles } from './data-table-styles.ts';
import { TableRowButton, TableRowLink } from './table-results.tsx';

export type DataTableRowAction<Row> =
  | (ItemAction<Row> & { readonly showTooltip?: boolean | undefined })
  | ({
      readonly kind?: undefined;
      readonly label?: ((row: Row) => string) | undefined;
      readonly showTooltip?: boolean | undefined;
    } & (
      | {
          readonly href: (row: Row) => string | null;
          readonly onActivate?: ((row: Row) => SyncVoid) | undefined;
          readonly disabled?: never;
        }
      | {
          readonly href?: never;
          readonly onActivate: (row: Row) => SyncVoid;
          readonly disabled?: boolean | undefined;
          readonly isDisabled?: ((row: Row) => boolean) | undefined;
        }
    ));

/** Resolves whether a specific row currently has an available primary action. */
export function isRowActionAvailable<Row>(action: DataTableRowAction<Row> | undefined, row: Row): boolean {
  if (action === undefined) {
    return false;
  }

  if (action.kind === 'navigation') {
    const href = action.href(row);

    return href !== null && href.length > 0;
  }

  if (action.kind === 'local') {
    return action.isDisabled?.(row) !== true;
  }

  if (action.href !== undefined) {
    const href = action.href(row);

    return href !== null && href.length > 0;
  }

  return action.disabled !== true && action.isDisabled?.(row) !== true;
}

function isPlainActivation(event: MouseEvent<HTMLElement>): boolean {
  if (event.defaultPrevented || event.button !== 0) {
    return false;
  }

  const hasCommandModifier = event.metaKey || event.ctrlKey;
  const hasAlternateModifier = event.altKey || event.shiftKey;

  if (hasCommandModifier || hasAlternateModifier) {
    return false;
  }

  return event.detail === 0 || event.currentTarget.ownerDocument.getSelection()?.isCollapsed !== false;
}

type RowTriggerProps<Row> = {
  /** The row's position among the supplied rows, which the table's one Tab stop moves by. */
  readonly index: number;
  readonly recordId: string;
  readonly row: Row;
  readonly action: DataTableRowAction<Row>;
  readonly isActive: boolean;
  readonly isCompact?: boolean;
  readonly children: ReactNode;
};

/** A row's primary link or button. Renders plain children when the row's action is unavailable (`href === null`). */
export function RowTrigger<Row>({
  index,
  recordId,
  row,
  action,
  isActive,
  isCompact = false,
  children,
}: RowTriggerProps<Row>): ReactNode {
  if (!isRowActionAvailable(action, row)) {
    return children;
  }

  const label = action.label?.(row);
  let trigger: ReactNode;

  if (action.kind === 'navigation') {
    const href = action.href(row);

    if (href === null || href.length === 0) {
      return children;
    }

    trigger = (
      <TableRowLink
        value={recordId}
        row={index}
        col={0}
        aria-label={label}
        href={href}
        data-row-action
        onClick={(event) => {
          if (action.onNavigate !== undefined && isPlainActivation(event)) {
            event.preventDefault();
            action.onNavigate(row, href);
          }
        }}
        {...stylex.props(styles.trigger, isCompact && styles.triggerCompact)}
      >
        {children}
      </TableRowLink>
    );
  } else if (action.kind === 'local') {
    trigger = (
      <TableRowButton
        value={recordId}
        row={index}
        col={0}
        type="button"
        aria-label={label}
        aria-pressed={isActive}
        data-row-action
        onClick={(event) => {
          if (isPlainActivation(event)) {
            action.onAction(row);
          }
        }}
        {...stylex.props(styles.trigger, isCompact && styles.triggerCompact)}
      >
        {children}
      </TableRowButton>
    );
  } else if (action.href !== undefined) {
    const href = action.href(row);

    if (href === null || href.length === 0) {
      return children;
    }

    trigger = (
      <TableRowLink
        value={recordId}
        row={index}
        col={0}
        aria-label={label}
        href={href}
        data-row-action
        onClick={(event) => {
          if (action.onActivate !== undefined && isPlainActivation(event)) {
            event.preventDefault();
            action.onActivate(row);
          }
        }}
        {...stylex.props(styles.trigger, isCompact && styles.triggerCompact)}
      >
        {children}
      </TableRowLink>
    );
  } else {
    trigger = (
      <TableRowButton
        value={recordId}
        row={index}
        col={0}
        type="button"
        aria-label={label}
        aria-pressed={isActive}
        data-row-action
        onClick={(event) => {
          if (isPlainActivation(event)) {
            action.onActivate(row);
          }
        }}
        {...stylex.props(styles.trigger, isCompact && styles.triggerCompact)}
      >
        {children}
      </TableRowButton>
    );
  }

  if (label === undefined || action.showTooltip !== true) {
    return trigger;
  }

  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={trigger} />
      <Tooltip.Popup side="top" align="start">
        {label}
      </Tooltip.Popup>
    </Tooltip.Root>
  );
}
