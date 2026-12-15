import { dispatch } from '@ui-sdk/core';
import { createContext, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import type { ChartRangeDetails, ChartRangeValue } from './chart-range.tsx';
import type { ChartInspectDetails, ChartInspectReason } from './chart.tsx';

type Link = {
  readonly inspected: string | null;
  readonly onInspectedChange: (id: string | null, details: ChartInspectDetails) => void;
};

const LinkedInspection = createContext<Link | undefined>(undefined);

export type ChartAxisProps = {
  /** Numeric position in axis units, independent of record selection. Null explicitly hides the cursor. */
  readonly cursorX?: number | null | undefined;
  readonly onCursorChange?: ((x: number | null, details: ChartInspectDetails) => void) | undefined;
  /** The analysis window does not change the visible domain. */
  readonly selectedRange?: ChartRangeValue | null | undefined;
  readonly onRangeChange?: ((range: ChartRangeValue | null, details: ChartRangeDetails) => void) | undefined;
};

type LinkedAxis = ChartAxisProps & {
  readonly selectedRange: ChartRangeValue | null;
  readonly onCursorChange: NonNullable<ChartAxisProps['onCursorChange']>;
};
const AxisContext = createContext<LinkedAxis | undefined>(undefined);

export type ChartLinkProps = ChartAxisProps & {
  readonly defaultCursorX?: number | null | undefined;
  readonly defaultSelectedRange?: ChartRangeValue | null | undefined;
  /** The record every figure inside shows as inspected, when the application holds it. */
  readonly inspected?: string | null | undefined;
  readonly defaultInspected?: string | null | undefined;
  /** Hears each change with its details: which figure's hover, press or key, or an agent's step. */
  readonly onInspectedChange?: ((id: string | null, details: ChartInspectDetails) => void) | undefined;
  readonly children: ReactNode;
};

/**
 * Links the figures inside it: inspecting a record in one highlights the record with the same id in the others. Give a
 * model, a run or a token one id everywhere and the page reads as one instrument.
 */
export function ChartLink({
  inspected,
  defaultInspected = null,
  onInspectedChange,
  cursorX,
  defaultCursorX,
  onCursorChange,
  selectedRange,
  defaultSelectedRange = null,
  onRangeChange,
  children,
}: ChartLinkProps): ReactNode {
  const [own, setOwn] = useState(defaultInspected);

  // An unspecified axis still allows older links to inspect a sample by its string ID.
  const [ownCursor, setOwnCursor] = useState(defaultCursorX);
  const [ownRange, setOwnRange] = useState(defaultSelectedRange);
  const axis: LinkedAxis = {
    cursorX: cursorX === undefined ? ownCursor : cursorX,
    selectedRange: selectedRange === undefined ? ownRange : selectedRange,
    onCursorChange: (x, details) => {
      onCursorChange?.(x, details);
      if (!details.canceled && cursorX === undefined) setOwnCursor(x);
    },
    onRangeChange:
      selectedRange === undefined
        ? (range, details) => {
            onRangeChange?.(range, details);
            if (!details.canceled) setOwnRange(range);
          }
        : onRangeChange,
  };

  const link: Link = {
    inspected: inspected === undefined ? own : inspected,
    onInspectedChange: (id, details) => {
      onInspectedChange?.(id, details);

      if (!details.canceled) {
        setOwn(id);
      }
    },
  };

  return (
    <LinkedInspection value={link}>
      <AxisContext value={axis}>{children}</AxisContext>
    </LinkedInspection>
  );
}

/**
 * The inspection a chart shares with its linked siblings: spread the result into `Chart`. Outside a link it is empty,
 * and the chart keeps its own inspection. An id the chart does not draw reads as nothing inspected.
 */
export function useLinkedInspection(): Partial<Link> {
  return useContext(LinkedInspection) ?? {};
}

/** A local value owns its axis. With no local value, changes also reach the enclosing link. */
export function useLinkedAxis(props: ChartAxisProps = {}): ChartAxisProps {
  const axis = useContext(AxisContext);
  const { cursorX, onCursorChange, selectedRange, onRangeChange } = props;
  if (!axis) return { cursorX, onCursorChange, selectedRange, onRangeChange };

  return {
    cursorX: cursorX === undefined ? axis.cursorX : cursorX,
    selectedRange: selectedRange === undefined ? axis.selectedRange : selectedRange,
    onCursorChange:
      cursorX !== undefined
        ? onCursorChange
        : (x, details) => {
            onCursorChange?.(x, details);
            if (!details.canceled) axis.onCursorChange(x, details);
          },
    onRangeChange:
      selectedRange !== undefined || !axis.onRangeChange
        ? onRangeChange
        : (range, details) => {
            onRangeChange?.(range, details);
            if (!details.canceled) axis.onRangeChange?.(range, details);
          },
  };
}

export type LinkedHighlightInput = {
  /** The ids a figure could highlight, such as its series. */
  readonly ids: ReadonlyArray<string>;
  /** The caller's own choice. Null highlights nothing; left out, the link decides. */
  readonly highlighted?: string | null | undefined;
};

/**
 * The record a figure draws at full strength while the others fade. That is the one the caller names, or else the
 * record the enclosing link inspects when it is one of the figure's own. So a table row or a term in the prose that
 * inspects a model lights up that model in every linked figure.
 */
export function useLinkedHighlight({ ids, highlighted }: LinkedHighlightInput): string | null {
  const inspected = useContext(LinkedInspection)?.inspected ?? null;

  if (highlighted !== undefined) {
    return highlighted;
  }

  return inspected !== null && ids.includes(inspected) ? inspected : null;
}

/** Why something outside the charts points them at a record: a hover, a press, focus arriving or leaving, or a call. */
export type ChartLinkInspectChange = {
  readonly reason: ChartInspectReason;
  /** The DOM event behind it, so the details say whether a pointer, a key or a screen reader caused it. */
  readonly event?: Event | undefined;
};

/** The linked inspection as a control outside the charts reads and sets it. */
export type ChartLinkControl = {
  readonly cursorX: number | null;
  readonly setCursorX: (x: number | null, change?: ChartLinkInspectChange) => boolean;
  readonly selectedRange: ChartRangeValue | null;
  readonly setSelectedRange: (
    range: ChartRangeValue | null,
    change?: { readonly reason: ChartRangeDetails['reason']; readonly event?: Event | undefined },
  ) => boolean;
  /** The record every linked figure shows as inspected, or null. */
  readonly inspected: string | null;
  /** Points every linked figure at a record, or at nothing. Returns false when a listener canceled the change. */
  readonly inspect: (id: string | null, change: ChartLinkInspectChange) => boolean;
};

/**
 * Lets prose or a diagram point the linked figures at a record, such as a highlighted term that marks its series in
 * every chart. The change reaches the link's listener with the same details a chart's own inspection sends. Outside a
 * link it is undefined.
 */
export function useChartLinkControl(): ChartLinkControl | undefined {
  const link = useContext(LinkedInspection);

  const axis = useContext(AxisContext);

  if (link === undefined || axis === undefined) {
    return undefined;
  }

  return {
    cursorX: axis.cursorX ?? null,
    selectedRange: axis.selectedRange,
    setCursorX: (x, { reason, event } = { reason: 'imperative' }) =>
      !dispatch({ options: () => axis }, 'onCursorChange', x, event === undefined ? { reason } : { reason, event }),
    setSelectedRange: (range, { reason, event } = { reason: 'imperative' }) =>
      axis.onRangeChange !== undefined &&
      !dispatch({ options: () => axis }, 'onRangeChange', range, event === undefined ? { reason } : { reason, event }),
    inspected: link.inspected,
    inspect: (id, { reason, event }) =>
      !dispatch(
        { options: () => ({ onInspectedChange: link.onInspectedChange }) },
        'onInspectedChange',
        id,
        event === undefined ? { reason } : { reason, event },
      ),
  };
}
