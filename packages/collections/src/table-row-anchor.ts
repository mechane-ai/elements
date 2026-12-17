import { Component } from 'react';
import type { RefObject } from 'react';

type AnchorProps = {
  readonly viewport: RefObject<HTMLElement | null>;
  readonly isVirtualized: boolean;
  readonly rowId: string;
};

type RowPosition = {
  readonly row: Element;
  readonly action: Element;
  readonly scroller: Element;
  readonly top: number;
};

function scrollParent(table: HTMLElement): Element {
  for (let parent = table.parentElement; parent !== null; parent = parent.parentElement) {
    if (/auto|scroll/u.test(getComputedStyle(parent).overflowY)) {
      return parent;
    }
  }

  return table.ownerDocument.scrollingElement ?? table.ownerDocument.documentElement;
}

function viewportTop(scroller: Element): number {
  return scroller === scroller.ownerDocument.scrollingElement ? 0 : scroller.getBoundingClientRect().top;
}

// React takes this snapshot just before changing the rows, so it includes even a scroll whose event hasn't fired.
export class TableRowAnchor extends Component<AnchorProps, unknown, RowPosition> {
  override getSnapshotBeforeUpdate(previous: AnchorProps): RowPosition | null {
    const { viewport, isVirtualized, rowId } = this.props;
    const table = viewport.current;
    if (table === null || previous.isVirtualized !== isVirtualized || previous.rowId !== rowId) {
      return null;
    }

    const action = table.ownerDocument.activeElement;
    if (!action?.matches('[data-row-action]') || !table.contains(action)) {
      return null;
    }

    const row = action.closest('tr');
    if (row?.dataset['rowId'] !== rowId) {
      return null;
    }

    const scroller = isVirtualized ? table : scrollParent(table);
    const bounds = row.getBoundingClientRect();
    const top = bounds.top - viewportTop(scroller);
    if (top + bounds.height <= 0 || top >= scroller.clientHeight) {
      return null;
    }

    return { row, action, scroller, top };
  }

  override componentDidUpdate(_props: AnchorProps, _state: unknown, position?: RowPosition | null) {
    if (!position || position.action !== position.row.ownerDocument.activeElement) {
      return;
    }

    const { row, scroller, top } = position;
    const shift = row.getBoundingClientRect().top - viewportTop(scroller) - top;
    if (shift !== 0) {
      scroller.scrollTop += shift;
    }
  }

  override render() {
    return null;
  }
}
