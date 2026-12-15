import * as stylex from '@stylexjs/stylex';
import { dispatch } from '@ui-sdk/core';
import { X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode, PointerEvent as ReactPointerEvent, WheelEvent } from 'react';
import { Badge, Button, FilterChips, Row, Text } from '../../../core/src/index.ts';
import { chartToneColors } from '../../../foundations/src/chart-tones.ts';
import type { ChartTone } from '../../../foundations/src/chart-tones.ts';
import { conditions, layers } from '../../../foundations/src/constants.stylex.ts';
import { colors, controls, radii, shadows, spacing, typography } from '../../../foundations/src/tokens.stylex.ts';
import { ChartCursor } from '../chart-cursor.tsx';
import { ChartData } from '../chart-data.tsx';
import { ChartReadout } from '../chart-frame.tsx';
import type { ChartAxisProps } from '../chart-link.tsx';
import { useLinkedAxis, useLinkedInspection } from '../chart-link.tsx';
import type { ChartRangeValue } from '../chart-range.tsx';
import { ChartRange, ChartRangeBand } from '../chart-range.tsx';
import { chartStyles } from '../chart-theme.ts';
import { Chart, inspectedLabel, plotLabel } from '../chart.tsx';
import type { ChartPoint } from '../chart.tsx';
import { formatValue } from '../figure/figure-format.ts';
import type { ValueFormat } from '../figure/figure-format.ts';
import { FigureEmpty, FigureFrame, FigureInvalid, FigureLoading } from '../figure/figure-frame.tsx';
import type { FigureProps, FigureSelectionProps } from '../figure/figure-props.ts';
import { useTones } from '../figure/tone-scope.tsx';
import { PlotAxes } from '../plot/plot-axes.tsx';
import { plotBox, plotMargins } from '../plot/plot-layout.ts';
import type { PlotBox, PlotTick } from '../plot/plot-layout.ts';
import { BarMark } from '../plot/plot-marks.tsx';
import { PlotClip, PlotSurface, usePlotSize } from '../plot/plot-surface.tsx';
import { continuousScale } from '../plot/scale.ts';
import type { NumericDomain } from '../plot/scale.ts';
import { linearTicks } from '../plot/ticks.ts';
import {
  clampRange,
  computeRelatedIds,
  fitSpanRange,
  packLaneSpans,
  panRange,
  scaleRange,
  shiftRange,
  TRACE_BAR_HEIGHT,
  TRACE_BAR_MIN_WIDTH,
  TRACE_LANE_PADDING,
  TRACE_ROW_HEIGHT,
  traceLinkGeometry,
  traceProblem,
  zoomRange,
} from './trace-timeline-layout.ts';
import type { TraceAction, TraceCategory, TraceLane, TraceLink, TraceSpan } from './trace-timeline-layout.ts';

/** Props for an APM-style swimlane span timeline with minimap zoom, panning, and causal highlighting. */
export type TraceTimelineProps = FigureProps &
  FigureSelectionProps &
  ChartAxisProps & {
    /** Takes precedence over selected, including an explicit null. */
    readonly selectedSpanId?: string | null | undefined;
    readonly onSpanActivate?: ((span: TraceSpan) => void) | undefined;
    readonly lanes: ReadonlyArray<TraceLane>;
    readonly spans: ReadonlyArray<TraceSpan>;
    /** Optional directed handoff or causal links drawn as orthogonal arrows between spans across lanes. */
    readonly links?: ReadonlyArray<TraceLink> | undefined;
    /** Full trace domain in `offsetFormat` units, such as `[0, 47.5]` seconds or `[0, 47500]` ms. */
    readonly domain: NumericDomain;
    /** Optional categories used to color-code bars and render clickable filter chips. */
    readonly categories?: ReadonlyArray<TraceCategory> | undefined;
    /** Controlled visible time window inside `domain`. Leave unset for uncontrolled zoom/pan. */
    readonly visibleRange?: NumericDomain | undefined;
    readonly onVisibleRangeChange?: ((range: NumericDomain) => void) | undefined;
    /** Called when the reader clears selection via Escape, empty canvas click, re-clicking the span, or Clear. */
    readonly onClearSelection?: (() => void) | undefined;
    /** How offsets and durations are formatted along the axis and selection bar. */
    readonly offsetFormat: ValueFormat;
    /**
     * Explicit span ids kept at full emphasis; when omitted, selection highlights ancestors, children, and
     * `relatedIds`.
     */
    readonly highlightedIds?: ReadonlyArray<string> | undefined;
    /** Called when the reader activates a span by double-clicking or pressing Enter while it is selected. */
    readonly onActivateSpan?: ((span: TraceSpan) => void) | undefined;
    /** Contextual actions rendered in the slim selection bar beneath the plot for the selected span. */
    readonly spanActions?: ((span: TraceSpan) => ReadonlyArray<TraceAction>) | undefined;
    /** Whether to display the brushable minimap overview scrubber above the swimlanes. Defaults to true. */
    readonly isMinimapVisible?: boolean | undefined;
    /** Label for the horizontal time axis. Defaults to "Elapsed". */
    readonly xTitle?: string | undefined;
  };

const MINIMAP_HEIGHT = 42;
const MINIMAP_BAR_HEIGHT = 4;
const MINIMAP_PAD = 6;
const HALF = 0.5;
const HIT_SLOP = 4;
const CURSOR_WIDTH = 10;
const TICK_SPACING_PX = 96;
const MIN_TICKS = 3;
const MINIMAP_STEP_DIVISOR = 200;
const WHEEL_DELTA_CLAMP = 80;
const WHEEL_ZOOM_SENSITIVITY = 0.004;
const DRAG_THRESHOLD_PX = 4;
const BAR_CORNER_RADIUS = 2;
const HOVER_CARD_MAX_WIDTH = 340;
const HOVER_CARD_GAP = 8;
const HOVER_CARD_FLIP_THRESHOLD = 64;
const SCRUB_PILL_HALF_PAD = 28;
const SCRUB_PILL_DROP = 2;
const PLOT_TOP_MARGIN = 4;
const COMPACT_PLOT_WIDTH = 680;
const COMPACT_LEFT_SHARE = 0.3;
const WIDE_LEFT_SHARE = 0.35;

const styles = stylex.create({
  shell: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: spacing.sm, minWidth: 0 },
  swatch: (color: string) => ({
    display: 'inline-block',
    width: 7,
    height: 7,
    borderRadius: BAR_CORNER_RADIUS,
    backgroundColor: color,
    flexShrink: 0,
  }),
  minimapBox: {
    position: 'relative',
    boxSizing: 'border-box',
    minWidth: 0,
    boxShadow: `inset 0 0 0 1px ${colors.line}`,
    borderRadius: radii.sm,
    backgroundColor: colors.canvas,
    overflow: 'hidden',
  },
  minimapFrame: (left: number, right: number) => ({ marginInlineStart: left, marginInlineEnd: right }),
  minimapSvg: { display: 'block', width: '100%', height: MINIMAP_HEIGHT, userSelect: 'none' },
  minimapBar: (color: string) => ({ fill: color, fillOpacity: 0.72 }),
  plotWrap: { position: 'relative', minWidth: 0, outlineStyle: 'none' },
  pannable: { cursor: 'grab' },
  panning: { cursor: 'grabbing', userSelect: 'none' },
  separator: { pointerEvents: 'none' },
  laneBand: { fill: colors.canvas, fillOpacity: 0.55, pointerEvents: 'none' },
  laneTrack: { fill: colors.line, fillOpacity: 0.35, pointerEvents: 'none' },
  linkGroup: { opacity: 0.9, pointerEvents: 'none' },
  linkGroupReceded: { opacity: 0.25 },
  linkPath: {
    fill: 'none',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    vectorEffect: 'non-scaling-stroke',
  },
  linkArrow: { stroke: 'none' },
  scrubHairline: {
    stroke: colors.muted,
    strokeOpacity: 0.5,
    strokeWidth: 1,
    pointerEvents: 'none',
    vectorEffect: 'non-scaling-stroke',
  },
  scrubPill: {
    position: 'absolute',
    transform: 'translateX(-50%)',
    pointerEvents: 'none',
    zIndex: layers.tooltip,
    paddingInline: spacing.xs,
    borderRadius: radii.sm,
    backgroundColor: colors.ink,
    color: colors.inverse,
    fontFamily: typography.fontFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
  },
  scrubPillPos: (left: number, top: number) => ({ left, top }),
  hoverCard: {
    position: 'absolute',
    boxSizing: 'border-box',
    pointerEvents: 'none',
    zIndex: layers.tooltip,
    display: 'grid',
    gap: spacing.xxs,
    paddingBlock: spacing.xs,
    paddingInline: spacing.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    boxShadow: shadows.popup,
    color: colors.ink,
    fontFamily: typography.fontFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
  },
  hoverCardAbove: (left: number, width: number, bottom: number) => ({ left, width, bottom }),
  hoverCardBelow: (left: number, width: number, top: number) => ({ left, width, top }),
  hoverHeader: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, minWidth: 0 },
  hoverLane: { display: 'flex', alignItems: 'center', gap: spacing.xs, minWidth: 0, flex: 1, color: colors.muted },
  hoverLaneText: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  hoverTiming: { color: colors.muted, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', flexShrink: 0 },
  hoverTitle: {
    color: colors.ink,
    fontWeight: typography.mediumWeight,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  hoverDetail: { color: colors.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  windowText: {
    fontSize: typography.captionSize,
    color: colors.muted,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
  },
  selectionBar: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingBlock: spacing.sm,
    paddingInline: spacing.md,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderInlineWidth: 0,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: 0,
    backgroundColor: colors.surface,
    color: colors.ink,
    boxShadow: shadows.selection,
    minWidth: 0,
  },
  selectionMeta: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    minWidth: 0,
    flex: '1 1 240px',
  },
  selectionTitle: {
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    maxWidth: 'min(100%, 340px)',
  },
  selectionTiming: {
    fontSize: typography.captionSize,
    color: colors.muted,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
  },
  selectionDetail: {
    minWidth: 0,
    fontSize: typography.captionSize,
    color: colors.muted,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    maxWidth: 'min(100%, 360px)',
  },
  selectionActions: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    marginInlineStart: 'auto',
    minWidth: 0,
  },
  actionLink: {
    'display': 'inline-flex',
    'alignItems': 'center',
    'gap': spacing.xs,
    'height': controls.compactHeight,
    'paddingInline': spacing.sm,
    'borderRadius': radii.sm,
    'borderWidth': 1,
    'borderStyle': 'solid',
    'borderColor': colors.line,
    'backgroundColor': colors.surface,
    'color': colors.ink,
    'fontFamily': typography.fontFamily,
    'fontSize': typography.captionSize,
    'textDecoration': 'none',
    'cursor': 'pointer',
    ':hover': { backgroundColor: { [conditions.hoverPointer]: colors.line } },
  },
});

type PlacedSpan = {
  readonly span: TraceSpan;
  readonly laneIndex: number;
  readonly laneLabel: string;
  readonly rawX1: number;
  readonly rawX2: number;
  readonly x1: number;
  readonly x2: number;
  readonly y: number;
  readonly isVisible: boolean;
  readonly tone: ChartTone;
  readonly duration: string;
  readonly offset: string;
  readonly isEmphasized: boolean;
};

type PointerTrack = {
  readonly clientX: number;
  readonly clientY: number;
  readonly pointerId: number;
  readonly action: 'pan' | 'brush' | 'clear';
  readonly range: NumericDomain;
  readonly start: number;
  readonly hasDragged: boolean;
};

function TraceHoverOverlay({
  mark,
  box,
  linkLabel,
}: {
  readonly mark: PlacedSpan;
  readonly box: PlotBox;
  readonly linkLabel?: string | undefined;
}): ReactNode {
  const cardWidth = Math.max(1, Math.min(HOVER_CARD_MAX_WIDTH, box.innerWidth));
  const preferredLeft = (mark.x1 + mark.x2) * HALF - cardWidth * HALF;
  const cardLeft = Math.max(box.left, Math.min(Math.max(box.left, box.right - cardWidth), preferredLeft));
  const barTop = mark.y - TRACE_BAR_HEIGHT * HALF;
  const barBottom = mark.y + TRACE_BAR_HEIGHT * HALF;
  const isAbove = barTop >= HOVER_CARD_FLIP_THRESHOLD;
  const headerLabel = linkLabel ?? mark.laneLabel;

  const hasDistinctDetail =
    mark.span.detail !== undefined && mark.span.detail !== '' && mark.span.detail !== mark.span.label;

  return (
    <div
      aria-hidden
      {...stylex.props(
        styles.hoverCard,
        isAbove
          ? styles.hoverCardAbove(cardLeft, cardWidth, box.height - barTop + HOVER_CARD_GAP)
          : styles.hoverCardBelow(cardLeft, cardWidth, barBottom + HOVER_CARD_GAP),
      )}
    >
      <div {...stylex.props(styles.hoverHeader)}>
        <span {...stylex.props(styles.hoverLane)}>
          <span {...stylex.props(styles.swatch(chartToneColors[mark.tone]))} />
          <span {...stylex.props(styles.hoverLaneText)}>{headerLabel}</span>
        </span>
        <span {...stylex.props(styles.hoverTiming)}>{`${mark.duration} · +${mark.offset}`}</span>
      </div>
      <span {...stylex.props(styles.hoverTitle)}>{mark.span.label}</span>
      {hasDistinctDetail && <span {...stylex.props(styles.hoverDetail)}>{mark.span.detail}</span>}
    </div>
  );
}

/**
 * An APM-style swimlane span timeline for multi-step execution traces. It draws color-coded duration bars stacked per
 * lane on a relative time axis. Readers can zoom and pan, highlight causally related spans, and trigger wired actions.
 */
export function TraceTimeline({
  lanes,
  spans,
  links,
  domain,
  categories,
  visibleRange,
  onVisibleRangeChange,
  onClearSelection,
  offsetFormat,
  selected: legacySelected,
  selectedSpanId,
  onSelectedChange,
  onSpanActivate,
  cursorX,
  onCursorChange,
  selectedRange,
  onRangeChange,
  highlightedIds,
  onActivateSpan,
  spanActions,
  isMinimapVisible = true,
  xTitle = 'Elapsed',
  ...figure
}: TraceTimelineProps): ReactNode {
  const { emptyLabel = 'No spans were recorded.', actions: callerActions, ...frame } = figure;
  const { title, locale } = frame;
  const size = usePlotSize('regular');
  const readoutId = useId();
  const tones = useTones();
  const link = useLinkedInspection();
  const selected = selectedSpanId === undefined ? legacySelected : selectedSpanId;
  const axis = useLinkedAxis({ cursorX, onCursorChange, selectedRange, onRangeChange });
  const [scrub, setScrub] = useState<number | null>(null);
  const [draft, setDraft] = useState<ChartRangeValue | null>(null);
  const analysisRange = draft ?? axis.selectedRange ?? null;
  const canActivate = onSpanActivate !== undefined || onActivateSpan !== undefined;
  const [internalRange, setInternalRange] = useState<NumericDomain>(domain);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const originRef = useRef<PointerTrack | null>(null);
  const dragged = useRef(false);

  if (frame.status === 'loading') {
    return <FigureLoading {...frame} height="regular" />;
  }

  const problem = traceProblem({ lanes, spans, domain });

  if (problem !== undefined) {
    return <FigureInvalid {...frame} message={problem} />;
  }

  const activeRange = clampRange(visibleRange ?? internalRange, domain);
  const fullSpan = Math.max(domain[1] - domain[0], 0);
  const visibleSpan = Math.max(activeRange[1] - activeRange[0], 0);
  const isZoomed = fullSpan > 0 && visibleSpan < fullSpan * 0.999;

  function setRange(next: NumericDomain): void {
    const clamped = clampRange(next, domain);

    if (visibleRange === undefined) {
      setInternalRange(clamped);
    }

    onVisibleRangeChange?.(clamped);
  }

  const categoryMap = new Map((categories ?? []).map((category) => [category.id, category]));
  const categoryCounts = new Map<string, number>();

  for (const span of spans) {
    if (span.category !== undefined) {
      categoryCounts.set(span.category, (categoryCounts.get(span.category) ?? 0) + 1);
    }
  }

  const visibleCategories = (categories ?? []).filter((category) => (categoryCounts.get(category.id) ?? 0) > 0);
  const hasCategories = visibleCategories.length > 0;

  const effectiveCategory =
    activeCategory !== null && visibleCategories.some((category) => category.id === activeCategory)
      ? activeCategory
      : null;

  const baseMargins = plotMargins({
    width: size.width,
    valueLabels: lanes.map((lane) => lane.label),
    hasXTitle: true,
    hasYTitle: false,
    leftShare: size.width < COMPACT_PLOT_WIDTH ? COMPACT_LEFT_SHARE : WIDE_LEFT_SHARE,
  });

  const margins = { ...baseMargins, top: PLOT_TOP_MARGIN };

  const innerWidth = Math.max(1, size.width - margins.left - margins.right);
  const minDurationExtent = visibleSpan > 0 ? (visibleSpan / innerWidth) * (TRACE_BAR_MIN_WIDTH + 2) : 0;
  const { rowBySpanId, rowCountByLane } = packLaneSpans({ lanes, spans, minExtent: minDurationExtent });
  let totalRows = 0;

  for (const count of rowCountByLane) {
    totalRows += count;
  }

  const height = margins.top + totalRows * TRACE_ROW_HEIGHT + lanes.length * TRACE_LANE_PADDING * 2 + margins.bottom;
  const box = plotBox({ width: size.width, height, margins });
  const scale = continuousScale({ domain: activeRange, range: [box.left, box.right] });
  const minimapWidth = Math.max(1, box.innerWidth);
  const minimapScale = continuousScale({ domain, range: [0, minimapWidth] });

  const bands: Array<{
    readonly lane: TraceLane;
    readonly index: number;
    readonly rowCount: number;
    readonly start: number;
    readonly end: number;
  }> = [];

  let bandCursor = box.top;

  for (const [index, lane] of lanes.entries()) {
    const rowCount = rowCountByLane[index] ?? 1;
    const laneHeight = rowCount * TRACE_ROW_HEIGHT + TRACE_LANE_PADDING * 2;

    bands.push({ lane, index, rowCount, start: bandCursor, end: bandCursor + laneHeight });

    bandCursor += laneHeight;
  }

  const bandByLaneId = new Map(bands.map((band) => [band.lane.id, band]));

  const laneTicks: ReadonlyArray<PlotTick> = bands.map((band) => ({
    key: band.lane.id,
    position: (band.start + band.end) * HALF,
    label: band.lane.label,
  }));

  function formatTimeOffset(value: number): string {
    return formatValue({ value, locale, format: offsetFormat });
  }

  const tickCount = Math.max(MIN_TICKS, Math.floor(box.innerWidth / TICK_SPACING_PX));
  const rawTicks = linearTicks(activeRange, tickCount);

  const xTicks: ReadonlyArray<PlotTick> = (rawTicks.length > 0 ? rawTicks : [activeRange[0]]).map((tick) => ({
    key: String(tick),
    position: scale.position(tick),
    label: formatTimeOffset(tick - domain[0]),
  }));

  const explicitHighlight = highlightedIds !== undefined && highlightedIds.length > 0 ? new Set(highlightedIds) : null;
  const selectionHighlight = computeRelatedIds(selected, spans, links);
  const activeHighlight = explicitHighlight ?? selectionHighlight ?? null;

  function resolveTone(span: TraceSpan, laneIndex: number): ChartTone {
    if (span.tone !== undefined) {
      return span.tone;
    }

    const category = span.category === undefined ? undefined : categoryMap.get(span.category);

    if (category !== undefined) {
      return category.tone;
    }

    return tones({ id: span.laneId, tone: lanes[laneIndex]?.tone, index: laneIndex });
  }

  const ordered = spans
    .map((span, index) => ({ span, index }))
    .toSorted((first, second) =>
      first.span.start === second.span.start ? first.index - second.index : first.span.start - second.span.start,
    )
    .map((entry) => entry.span);

  const placed: ReadonlyArray<PlacedSpan> = ordered.map((span) => {
    const band = bandByLaneId.get(span.laneId);
    const laneIndex = band?.index ?? 0;
    const row = rowBySpanId.get(span.id) ?? 0;
    const y = (band?.start ?? box.top) + TRACE_LANE_PADDING + (row + HALF) * TRACE_ROW_HEIGHT;
    const rawX1 = scale.position(span.start);
    const rawX2 = Math.max(rawX1 + TRACE_BAR_MIN_WIDTH, scale.position(span.end));
    const x1 = Math.max(box.left, rawX1);
    const x2 = Math.min(box.right, rawX2);
    const isVisible = span.end >= activeRange[0] && span.start <= activeRange[1];
    const tone = resolveTone(span, laneIndex);
    const duration = formatTimeOffset(span.end - span.start);
    const offset = formatTimeOffset(span.start - domain[0]);
    const isCategoryMatch = effectiveCategory === null || span.category === effectiveCategory;
    const isHighlightMatch = activeHighlight === null || activeHighlight.has(span.id);
    const isEmphasized = isCategoryMatch && isHighlightMatch;

    return {
      span,
      laneIndex,
      laneLabel: band?.lane.label ?? span.laneId,
      rawX1,
      rawX2,
      x1,
      x2,
      y,
      isVisible,
      tone,
      duration,
      offset,
      isEmphasized,
    };
  });

  const placedById = new Map(placed.map((entry) => [entry.span.id, entry]));

  const allItems = placed.map(({ span, laneLabel, duration, offset }) => ({
    id: span.id,
    label: [laneLabel, span.label, duration, `at +${offset}`, span.badge, span.detail]
      .filter((part) => part !== undefined && part !== '')
      .join(' · '),
  }));

  const items = allItems.filter((item) => placedById.get(item.id)?.isVisible);
  const selectedPlaced = selected == null ? undefined : placedById.get(selected);

  function activate(span: TraceSpan): void {
    onSpanActivate?.(span);
    onActivateSpan?.(span);
  }

  function preview(value: number | null, event: PointerEvent): void {
    const canceled = dispatch({ options: () => axis }, 'onCursorChange', value, { reason: 'item-hover', event });
    if (!canceled && axis.cursorX === undefined) setScrub(value);
  }

  function locate(point: ChartPoint): string | undefined {
    const x = (point.x / (point.width || box.width)) * box.width;
    const y = (point.y / (point.height || box.height)) * box.height;

    let bestId: string | undefined = undefined;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const mark of placed) {
      const isAcross = x >= mark.x1 - HIT_SLOP && x <= mark.x2 + HIT_SLOP;
      const isNearRow = Math.abs(y - mark.y) <= TRACE_ROW_HEIGHT * HALF;

      if (mark.isVisible && isAcross && isNearRow) {
        const cx = Math.max(mark.x1, Math.min(mark.x2, x));
        const dist = Math.hypot(x - cx, y - mark.y);

        if (dist <= bestDist) {
          bestDist = dist;
          bestId = mark.span.id;
        }
      }
    }

    return bestId;
  }

  function handleWheel(event: WheelEvent<HTMLDivElement>): void {
    if (fullSpan <= 0) {
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const pointerX = event.clientX - rect.left;
    const anchorRatio = Math.max(0, Math.min(1, (pointerX - box.left) / Math.max(1, box.innerWidth)));

    if (event.ctrlKey || event.metaKey || event.shiftKey) {
      event.preventDefault();

      const clamped = Math.max(-WHEEL_DELTA_CLAMP, Math.min(WHEEL_DELTA_CLAMP, event.deltaY));
      const factor = Math.exp(clamped * WHEEL_ZOOM_SENSITIVITY);

      setRange(scaleRange({ visible: activeRange, domain, factor, anchorRatio }));

      return;
    }

    if (isZoomed && Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
      event.preventDefault();

      const delta = (event.deltaX / Math.max(1, box.innerWidth)) * visibleSpan;

      setRange(shiftRange({ visible: activeRange, domain, delta }));
    }
  }

  function timeAtPointer(event: ReactPointerEvent<HTMLDivElement>, range: NumericDomain = activeRange): number {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) * box.width) / (rect.width || box.width);
    const ratio = Math.max(0, Math.min(1, (x - box.left) / box.innerWidth));
    return range[0] + ratio * (range[1] - range[0]);
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    dragged.current = false;
    if (event.button !== 0 || event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    const point = { x: event.clientX - rect.left, y: event.clientY - rect.top, width: rect.width, height: rect.height };
    if (locate(point) !== undefined) return;

    const brush = axis.onRangeChange !== undefined && visibleSpan > 0 && (!isZoomed || event.shiftKey);
    const action = brush ? 'brush' : isZoomed ? 'pan' : 'clear';
    originRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      range: activeRange,
      start: timeAtPointer(event),
      action,
      hasDragged: false,
    };
    if (action !== 'clear') event.currentTarget.setPointerCapture?.(event.pointerId);
    setIsPanning(action === 'pan');
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
    const origin = originRef.current;
    if (!origin) {
      preview(timeAtPointer(event), event.nativeEvent);
      return;
    }
    if (event.pointerId !== origin.pointerId) return;
    const dx = event.clientX - origin.clientX;
    if (!origin.hasDragged && Math.hypot(dx, event.clientY - origin.clientY) <= DRAG_THRESHOLD_PX) return;
    dragged.current = true;
    originRef.current = { ...origin, hasDragged: true };
    if (origin.action === 'brush') {
      const end = timeAtPointer(event, origin.range);
      setDraft([Math.min(origin.start, end), Math.max(origin.start, end)]);
    } else if (origin.action === 'pan') {
      const delta = -(dx / Math.max(1, box.innerWidth)) * (origin.range[1] - origin.range[0]);
      setRange(shiftRange({ visible: origin.range, domain, delta }));
    }
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>): void {
    const origin = originRef.current;
    if (!origin || event.pointerId !== origin.pointerId) return;
    handlePointerCancel();
    dragged.current =
      origin.hasDragged ||
      Math.hypot(event.clientX - origin.clientX, event.clientY - origin.clientY) > DRAG_THRESHOLD_PX;
    if (!dragged.current) {
      if (selected != null) onClearSelection?.();
      return;
    }
    if (origin.action === 'brush') {
      const end = timeAtPointer(event, origin.range);
      if (end !== origin.start) {
        const range: ChartRangeValue = [Math.min(origin.start, end), Math.max(origin.start, end)];
        dispatch({ options: () => axis }, 'onRangeChange', range, { reason: 'drag', event: event.nativeEvent });
      }
    }
  }

  function handlePointerCancel(): void {
    originRef.current = null;
    setDraft(null);
    setIsPanning(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    switch (event.key) {
      case '+':
      case '=':
        event.preventDefault();
        setRange(zoomRange({ visible: activeRange, domain, direction: 'in' }));

        break;
      case '-':
        event.preventDefault();
        setRange(zoomRange({ visible: activeRange, domain, direction: 'out' }));

        break;
      case '0':
        event.preventDefault();
        setRange(domain);

        break;
      case '[':
        if (isZoomed) {
          event.preventDefault();
          setRange(panRange({ visible: activeRange, domain, direction: 'left' }));
        }

        break;
      case ']':
        if (isZoomed) {
          event.preventDefault();
          setRange(panRange({ visible: activeRange, domain, direction: 'right' }));
        }

        break;
      case 'Escape':
        if (originRef.current) {
          event.preventDefault();
          handlePointerCancel();
        } else if (selected != null) {
          event.preventDefault();
          onClearSelection?.();
        } else if (analysisRange !== null && axis.onRangeChange) {
          event.preventDefault();
          dispatch({ options: () => axis }, 'onRangeChange', null, { reason: 'clear-press', event: event.nativeEvent });
        }

        break;
      default:
        break;
    }
  }

  const windowSummary = `${formatTimeOffset(activeRange[0] - domain[0])} – ${formatTimeOffset(activeRange[1] - domain[0])}`;

  const toolbarActions = (
    <Row>
      <span {...stylex.props(styles.windowText)}>{windowSummary}</span>
      <Button
        variant="outline"
        density="compact"
        onClick={() => setRange(zoomRange({ visible: activeRange, domain, direction: 'out' }))}
        disabled={!isZoomed}
        aria-label="Zoom out"
      >
        −
      </Button>
      <Button
        variant="outline"
        density="compact"
        onClick={() => setRange(zoomRange({ visible: activeRange, domain, direction: 'in' }))}
        disabled={fullSpan <= 0}
        aria-label="Zoom in"
      >
        +
      </Button>
      {selectedPlaced !== undefined && (
        <Button
          variant="outline"
          density="compact"
          onClick={() => setRange(fitSpanRange(selectedPlaced.span, domain))}
          aria-label="Zoom to selected span"
        >
          Fit span
        </Button>
      )}
      {isZoomed && (
        <Button variant="ghost" density="compact" onClick={() => setRange(domain)} aria-label="Reset zoom">
          Reset
        </Button>
      )}
      {callerActions}
    </Row>
  );

  const actionsForSelected =
    selectedPlaced !== undefined && spanActions !== undefined ? spanActions(selectedPlaced.span) : [];

  const hasDefaultInspect = canActivate && actionsForSelected.length === 0;

  const selectionBar =
    selectedPlaced === undefined ? null : (
      <div role="region" aria-label="Selected span actions" {...stylex.props(styles.selectionBar)}>
        <div {...stylex.props(styles.selectionMeta)}>
          <span {...stylex.props(styles.swatch(chartToneColors[selectedPlaced.tone]))} />
          <span title={selectedPlaced.span.label} {...stylex.props(styles.selectionTitle)}>
            <Text>{selectedPlaced.span.label}</Text>
          </span>
          <span {...stylex.props(styles.selectionTiming)}>
            {`${selectedPlaced.duration} (+${selectedPlaced.offset})`}
          </span>
          {selectedPlaced.span.badge !== undefined && <Badge>{selectedPlaced.span.badge}</Badge>}
          {selectedPlaced.span.detail !== undefined && (
            <span title={selectedPlaced.span.detail} {...stylex.props(styles.selectionDetail)}>
              {selectedPlaced.span.detail}
            </span>
          )}
        </div>
        <div {...stylex.props(styles.selectionActions)}>
          {actionsForSelected.map((action) =>
            action.href === undefined ? (
              <Button key={action.id} variant="outline" density="compact" onClick={action.onSelect}>
                {action.label}
              </Button>
            ) : (
              <a
                key={action.id}
                href={action.href}
                target={action.isExternal === true ? '_blank' : undefined}
                rel={action.isExternal === true ? 'noreferrer' : undefined}
                {...stylex.props(styles.actionLink)}
              >
                {action.label}
              </a>
            ),
          )}
          {hasDefaultInspect && (
            <Button variant="solid" density="compact" onClick={() => activate(selectedPlaced.span)}>
              Inspect span
            </Button>
          )}
          {onClearSelection !== undefined && (
            <Button variant="ghost" density="compact" onClick={onClearSelection} aria-label="Clear selection">
              <X size={14} aria-hidden />
              Clear
            </Button>
          )}
        </div>
      </div>
    );

  const minimapStep = fullSpan > 0 ? fullSpan / MINIMAP_STEP_DIVISOR : 1;

  return (
    <Chart
      items={items}
      inspected={link.inspected}
      onInspectedChange={(id, details) => {
        link.onInspectedChange?.(id, details);
        if (details.canceled || details.reason === 'item-hover' || details.reason === 'item-press') return;
        const x = id === null ? null : (placedById.get(id)?.span.start ?? null);
        axis.onCursorChange?.(x, details);
        if (!details.canceled && axis.cursorX === undefined) setScrub(x);
      }}
      place={(id) => {
        const mark = placedById.get(id);
        if (!mark) return undefined;
        return {
          left: mark.rawX1,
          right: mark.rawX2,
          top: mark.y - TRACE_ROW_HEIGHT * HALF,
          bottom: mark.y + TRACE_ROW_HEIGHT * HALF,
        };
      }}
      locate={locate}
      selected={selected ?? null}
      onSelect={
        onSelectedChange === undefined && onClearSelection === undefined && !canActivate
          ? undefined
          : (id, details) => {
              const mark = placedById.get(id);
              if (!mark) return;
              if (details.event instanceof KeyboardEvent) {
                if (id !== selected) onSelectedChange?.(id, details);
                if (!details.canceled) activate(mark.span);
                return;
              }
              if (dragged.current) return;
              const isMultiClick = details.event instanceof MouseEvent && details.event.detail >= 2;
              if (id === selected && !isMultiClick && onClearSelection) {
                onClearSelection();
                return;
              }
              onSelectedChange?.(id, details);
            }
      }
      render={(figureProps, { inspected, cursor }) => {
        const cursorMark = cursor === null ? undefined : placedById.get(cursor);
        const inspectedMark = inspected === null ? undefined : placedById.get(inspected);
        const isInspectedVisible = inspectedMark !== undefined && inspectedMark.isVisible;
        const activeCursorX = axis.cursorX === undefined ? (scrub ?? inspectedMark?.span.start) : axis.cursorX;
        const cursorPosition =
          activeCursorX != null && activeCursorX >= activeRange[0] && activeCursorX <= activeRange[1]
            ? scale.position(activeCursorX)
            : undefined;

        return (
          <FigureFrame
            {...frame}
            actions={toolbarActions}
            figure={figureProps}
            footer={
              spans.length === 0 ? undefined : (
                <ChartReadout id={readoutId}>{inspectedLabel(items, inspected)}</ChartReadout>
              )
            }
          >
            {spans.length === 0 ? (
              <FigureEmpty>{emptyLabel}</FigureEmpty>
            ) : (
              <div {...stylex.props(styles.shell)}>
                {hasCategories && (
                  <FilterChips
                    label="Filter by span category"
                    allLabel="All"
                    value={effectiveCategory}
                    onValueChange={setActiveCategory}
                    options={visibleCategories.map((category) => ({
                      id: category.id,
                      label: category.label,
                      color: chartToneColors[category.tone],
                      count: categoryCounts.get(category.id) ?? 0,
                    }))}
                  />
                )}

                {isMinimapVisible && fullSpan > 0 && (
                  <div
                    {...stylex.props(
                      styles.minimapBox,
                      styles.minimapFrame(box.left, Math.max(0, box.width - box.right)),
                    )}
                  >
                    <ChartRange
                      value={isZoomed ? activeRange : null}
                      onValueChange={(nextRange) => setRange(nextRange ?? domain)}
                      min={domain[0]}
                      max={domain[1]}
                      step={minimapStep}
                      describe={(range) =>
                        `${formatTimeOffset(range[0] - domain[0])} to ${formatTimeOffset(range[1] - domain[0])}`
                      }
                      label={`${title} zoom minimap`}
                      left={0}
                      width={minimapWidth}
                      height={MINIMAP_HEIGHT}
                    >
                      <svg
                        aria-hidden
                        height={MINIMAP_HEIGHT}
                        viewBox={`0 0 ${minimapWidth} ${MINIMAP_HEIGHT}`}
                        preserveAspectRatio="none"
                        {...stylex.props(styles.minimapSvg)}
                      >
                        {placed.map((mark) => {
                          const mx1 = minimapScale.position(mark.span.start);
                          const mx2 = Math.max(mx1 + 2, minimapScale.position(mark.span.end));
                          const laneRatio = lanes.length > 1 ? mark.laneIndex / (lanes.length - 1) : HALF;
                          const my = MINIMAP_PAD + laneRatio * (MINIMAP_HEIGHT - MINIMAP_PAD * 2 - MINIMAP_BAR_HEIGHT);

                          return (
                            <rect
                              key={`mini-${mark.span.id}`}
                              x={mx1}
                              y={my}
                              width={Math.max(2, mx2 - mx1)}
                              height={MINIMAP_BAR_HEIGHT}
                              rx={BAR_CORNER_RADIUS}
                              {...stylex.props(styles.minimapBar(chartToneColors[mark.tone]))}
                            />
                          );
                        })}
                      </svg>
                    </ChartRange>
                  </div>
                )}

                <div
                  onWheel={handleWheel}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerCancel}
                  onKeyDown={handleKeyDown}
                  onPointerLeave={(event) => preview(null, event.nativeEvent)}
                  onDoubleClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    const id = locate({
                      x: event.clientX - rect.left,
                      y: event.clientY - rect.top,
                      width: rect.width,
                      height: rect.height,
                    });
                    const mark = id === undefined ? undefined : placedById.get(id);
                    if (mark) activate(mark.span);
                  }}
                  {...stylex.props(styles.plotWrap, isZoomed && styles.pannable, isPanning && styles.panning)}
                >
                  <PlotSurface
                    plotRef={size.ref}
                    box={box}
                    label={plotLabel({
                      title,
                      marks: 'spans',
                      isSelectable: onSelectedChange !== undefined || canActivate,
                    })}
                    readoutId={readoutId}
                    overlay={
                      <>
                        {isInspectedVisible && !draft && <TraceHoverOverlay mark={inspectedMark} box={box} />}
                        {cursorPosition !== undefined && activeCursorX != null && (
                          <span
                            aria-hidden
                            {...stylex.props(
                              styles.scrubPill,
                              styles.scrubPillPos(
                                Math.max(
                                  box.left + SCRUB_PILL_HALF_PAD,
                                  Math.min(box.right - SCRUB_PILL_HALF_PAD, cursorPosition),
                                ),
                                box.bottom + SCRUB_PILL_DROP,
                              ),
                            )}
                          >
                            {`+${formatTimeOffset(activeCursorX - domain[0])}`}
                          </span>
                        )}
                      </>
                    }
                  >
                    {bands.map((band, index) =>
                      index % 2 === 1 ? (
                        <rect
                          key={`band-${band.lane.id}`}
                          x={box.left}
                          y={band.start}
                          width={box.innerWidth}
                          height={band.end - band.start}
                          {...stylex.props(styles.laneBand)}
                        />
                      ) : null,
                    )}
                    <PlotAxes box={box} xTicks={xTicks} yTicks={laneTicks} xTitle={xTitle} grid="x" />
                    {bands.slice(1).map((band) => (
                      <line
                        key={band.lane.id}
                        x1={box.left}
                        x2={box.right}
                        y1={band.start}
                        y2={band.start}
                        {...stylex.props(chartStyles.grid, styles.separator)}
                      />
                    ))}
                    <PlotClip box={box}>
                      {bands.map((band) =>
                        Array.from({ length: band.rowCount }, (_, row) => (
                          <rect
                            key={`track-${band.lane.id}-${row}`}
                            x={box.left}
                            y={
                              band.start +
                              TRACE_LANE_PADDING +
                              row * TRACE_ROW_HEIGHT +
                              (TRACE_ROW_HEIGHT - TRACE_BAR_HEIGHT) * HALF
                            }
                            width={box.innerWidth}
                            height={TRACE_BAR_HEIGHT}
                            rx={BAR_CORNER_RADIUS}
                            {...stylex.props(styles.laneTrack)}
                          />
                        )),
                      )}
                      {analysisRange && <ChartRangeBand range={analysisRange} scale={scale} box={box} />}
                      {placed.map((mark) => {
                        if (!mark.isVisible) {
                          return null;
                        }

                        const width = Math.max(TRACE_BAR_MIN_WIDTH, mark.x2 - mark.x1);

                        return (
                          <BarMark
                            key={mark.span.id}
                            mark={mark.span.id}
                            x={mark.x1}
                            y={mark.y - TRACE_BAR_HEIGHT * HALF}
                            width={width}
                            height={TRACE_BAR_HEIGHT}
                            rx={BAR_CORNER_RADIUS}
                            tone={mark.tone}
                            emphasis={mark.isEmphasized ? 'normal' : 'receded'}
                            isInspected={inspected === mark.span.id}
                            isSelected={selected === mark.span.id}
                          />
                        );
                      })}
                      {(links ?? []).map((traceLink) => {
                        const fromMark = placedById.get(traceLink.fromSpanId);
                        const toMark = placedById.get(traceLink.toSpanId);

                        if (fromMark === undefined || toMark === undefined) {
                          return null;
                        }

                        const minX = Math.min(fromMark.rawX1, toMark.rawX1);
                        const maxX = Math.max(fromMark.rawX2, toMark.rawX2);

                        if (maxX < box.left - TRACE_BAR_MIN_WIDTH || minX > box.right + TRACE_BAR_MIN_WIDTH) {
                          return null;
                        }

                        const geometry = traceLinkGeometry({
                          from: { x1: fromMark.rawX1, x2: fromMark.rawX2, y: fromMark.y },
                          to: { x1: toMark.rawX1, x2: toMark.rawX2, y: toMark.y },
                        });

                        const color = chartToneColors[traceLink.tone ?? 'positive'];

                        const isEmphasized =
                          activeHighlight === null
                            ? fromMark.isEmphasized || toMark.isEmphasized
                            : activeHighlight.has(traceLink.fromSpanId) || activeHighlight.has(traceLink.toSpanId);

                        return (
                          <g
                            key={traceLink.id}
                            {...stylex.props(
                              chartStyles.emphasis,
                              styles.linkGroup,
                              !isEmphasized && styles.linkGroupReceded,
                            )}
                          >
                            {traceLink.label !== undefined && traceLink.label.length > 0 && (
                              <title>{traceLink.label}</title>
                            )}
                            <path d={geometry.path} stroke={color} {...stylex.props(styles.linkPath)} />
                            <path d={geometry.arrowPath} fill={color} {...stylex.props(styles.linkArrow)} />
                          </g>
                        );
                      })}
                    </PlotClip>
                    {cursorPosition !== undefined && (
                      <line
                        data-mechane-cursor-x={activeCursorX}
                        x1={cursorPosition}
                        x2={cursorPosition}
                        y1={box.top}
                        y2={box.bottom}
                        {...stylex.props(styles.scrubHairline)}
                      />
                    )}
                    {cursorMark !== undefined && cursorMark.isVisible && (
                      <ChartCursor
                        x={(cursorMark.x1 + cursorMark.x2) * HALF}
                        top={box.top}
                        bottom={box.bottom}
                        width={CURSOR_WIDTH}
                      />
                    )}
                  </PlotSurface>
                </div>

                {analysisRange && (
                  <div {...stylex.props(styles.selectionMeta, styles.windowText)}>
                    <span role="status">{`Selected range: ${formatTimeOffset(analysisRange[0] - domain[0])} to ${formatTimeOffset(analysisRange[1] - domain[0])}`}</span>
                    {axis.onRangeChange && (
                      <Button
                        variant="ghost"
                        density="compact"
                        onClick={(event) => {
                          dispatch({ options: () => axis }, 'onRangeChange', null, {
                            reason: 'clear-press',
                            event: event.nativeEvent,
                          });
                        }}
                      >
                        Clear range
                      </Button>
                    )}
                  </div>
                )}
                {selectionBar}

                <ChartData
                  label={`${title} spans`}
                  columns={[{ id: 'span', label: 'Span' }]}
                  rows={allItems.map((item) => ({ id: item.id, values: [item.label] }))}
                />
              </div>
            )}
          </FigureFrame>
        );
      }}
    />
  );
}
