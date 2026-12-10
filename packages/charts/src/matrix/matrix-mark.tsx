import * as stylex from '@stylexjs/stylex';
import type { MouseEvent, ReactNode } from 'react';
import { RouteLink } from '../../../core/src/index.ts';
import type { ItemAction } from '../../../foundations/src/action.ts';
import { conditions } from '../../../foundations/src/constants.stylex.ts';
import { colors, controls } from '../../../foundations/src/tokens.stylex.ts';
import { chartStyles } from '../chart-theme.ts';
import { ChartMark } from '../chart.tsx';
import type { MatrixAxisItem, MatrixCell } from './matrix-types.ts';

export function isPlainLeftClick(event: MouseEvent<HTMLElement>): boolean {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.shiftKey
  );
}

export function renderMatrixAxisLabel(
  item: MatrixAxisItem,
  action: ItemAction<MatrixAxisItem> | undefined,
): { readonly content: ReactNode; readonly isInteractive: boolean } {
  const shown = item.axisLabel ?? item.label;

  if (action === undefined) {
    return { content: shown, isInteractive: false };
  }

  if (action.kind === 'navigation') {
    const href = action.href(item);

    if (href === null || href.length === 0) {
      return { content: shown, isInteractive: false };
    }

    return {
      isInteractive: true,
      content: (
        <RouteLink
          href={href}
          aria-label={action.label?.(item) ?? item.label}
          onClick={(event) => {
            if (action.onNavigate !== undefined && isPlainLeftClick(event)) {
              event.preventDefault();
              action.onNavigate(item, href);
            }
          }}
        >
          {shown}
        </RouteLink>
      ),
    };
  }

  if (action.isDisabled?.(item) === true) {
    return { content: shown, isInteractive: false };
  }

  return {
    isInteractive: true,
    content: (
      <button type="button" aria-label={action.label(item)} onClick={() => action.onAction(item)}>
        {shown}
      </button>
    ),
  };
}

/** How a preset marks a coordinate: left blank, outlined (a confusion diagonal), or drawn in gray as context. */
export type MatrixMarking = 'hidden' | 'outlined' | 'context';

/** One drawn coordinate as both matrix drawings read it. */
export type MatrixCellView = {
  /** The chart item id: the supplied cell's id, or the coordinate's id where no cell was supplied. */
  readonly id: string;
  /** Stable DOM element id referenced by `aria-activedescendant` on the matrix plot. */
  readonly domId?: string | undefined;
  readonly row: MatrixAxisItem;
  readonly column: MatrixAxisItem;
  readonly cell: MatrixCell | undefined;
  /** The full sentence: coordinate and exact value. */
  readonly label: string;
  /** The square cell's text: its short value or its state glyph. */
  readonly glyph: string;
  readonly fill: string | undefined;
  readonly isOutside: boolean;
  readonly marking: MatrixMarking | undefined;
  /** The range's outer edges this cell draws, as an inset shadow. */
  readonly edges: string | undefined;
  readonly isSelected: boolean;
  readonly isInspected: boolean;
  readonly isCursor: boolean;
  /** Optional navigation destination when `cellAction` is a navigation action. */
  readonly href?: string | undefined;
  readonly onNavigate?: ((event: MouseEvent<HTMLAnchorElement>) => void) | undefined;
  /** Optional local action callback when `cellAction` is a local action. */
  readonly onActivate?: (() => void) | undefined;
};

const styles = stylex.create({
  interactive: {
    'cursor': 'pointer',
    'textDecorationLine': 'none',
    'outlineStyle': 'none',
    ':active': { borderColor: colors.ink },
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineColor: colors.focus,
      outlineStyle: 'solid',
      outlineOffset: -2,
    },
    ':hover': { borderColor: { [conditions.hoverPointer]: colors.ink } },
  },
  marked: { outlineWidth: controls.focusWidth, outlineColor: colors.focus, outlineStyle: 'solid', outlineOffset: -2 },
  edges: (shadow: string) => ({ boxShadow: shadow }),
});

export type MatrixMarkProps = {
  readonly view: MatrixCellView;
  /** True when the application takes selection requests: a supplied cell is then a button. */
  readonly isSelectable: boolean;
  readonly appearance: ReadonlyArray<stylex.StyleXStyles | false | undefined>;
  readonly children?: ReactNode;
};

/** One inspectable matrix cell with its range edges, selection, navigation link, and keyboard cursor. */
export function MatrixMark({ view, isSelectable, appearance, children }: MatrixMarkProps): ReactNode {
  const isMarked = view.isInspected || view.isSelected;
  const isLink = view.href !== undefined;
  const isLocalButton = !isLink && view.onActivate !== undefined;
  const isSelectButton = !isLink && !isLocalButton && isSelectable && view.cell !== undefined;
  const isInteractive = isLink || isLocalButton || isSelectButton;

  const renderElement = isLink ? (
    <RouteLink id={view.domId} href={view.href} tabIndex={-1} onClick={view.onNavigate} />
  ) : isLocalButton ? (
    <button id={view.domId} type="button" tabIndex={-1} onClick={view.onActivate} />
  ) : isSelectButton ? (
    <button id={view.domId} type="button" tabIndex={-1} aria-pressed={view.isSelected} />
  ) : (
    <span id={view.domId} role="img" />
  );

  return (
    <ChartMark
      value={view.id}
      data-matrix-row={view.row.id}
      data-matrix-column={view.column.id}
      render={renderElement}
      aria-label={view.label}
      title={view.label}
      {...stylex.props(
        ...appearance,
        isInteractive && styles.interactive,
        view.edges !== undefined && styles.edges(view.edges),
        isMarked && styles.marked,
        !isMarked && view.isCursor && chartStyles.cursor,
      )}
    >
      {children}
    </ChartMark>
  );
}
