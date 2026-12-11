import * as stylex from '@stylexjs/stylex';
import { useId, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { FloatingHoverCard, useFloatingHoverCard } from '../../core/src/floating-hover-card.tsx';
import type { FloatingHoverContent, FloatingHoverController } from '../../core/src/floating-hover-card.tsx';
import { accessibility } from '../../foundations/src/accessibility.ts';
import type { SyncVoid } from '../../foundations/src/action.ts';
import { conditions } from '../../foundations/src/constants.stylex.ts';
import { isCurrentPageClick } from '../../foundations/src/current-page-click.ts';
import {
  chartColors,
  colors,
  controls,
  motion,
  radii,
  spacing,
  typography,
} from '../../foundations/src/tokens.stylex.ts';

export type RunProgressItemState =
  | 'queued'
  | 'running'
  | 'retrying'
  | 'positive'
  | 'negative'
  | 'neutral'
  | 'complete'
  | 'failed'
  | 'canceled';

export type RunProgressRegime = 'tiles' | 'packed' | 'cohorts';

export type RunProgressNumericTone = 'above' | 'average' | 'below';

export type RunProgressSubjectOverflow = 'bar' | 'recent';

export interface RunProgressItem {
  readonly id: string;
  readonly label: string;
  readonly secondary?: string | undefined;
  readonly state: RunProgressItemState;
  readonly shortLabel?: string | undefined;
  readonly detail?: string | undefined;
  readonly href?: string | undefined;
  readonly onNavigate?: (() => SyncVoid) | undefined;
  readonly groupGapBefore?: boolean | undefined;
  readonly numericTone?: RunProgressNumericTone | undefined;
  readonly tooltipTitle?: string | undefined;
  readonly tooltipDetail?: string | undefined;
}

export interface RunProgressCohort {
  readonly id: string;
  readonly label: string;
  readonly secondary?: string | undefined;
  readonly planned: number;
  readonly completed: number;
  readonly errors: number;
  readonly running: number;
  readonly queued: number;
  readonly positive?: number | undefined;
  readonly negative?: number | undefined;
  readonly neutral?: number | undefined;
  readonly href?: string | undefined;
  readonly onNavigate?: (() => SyncVoid) | undefined;
}

export interface RunProgressBenchmark {
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly baseline: number;
  readonly deltaLabel?: string | undefined;
  readonly rankLabel?: string | undefined;
  readonly ariaLabel?: string | undefined;
}

export interface RunProgressSubjectRow {
  readonly id: string;
  readonly label: string;
  readonly secondary?: string | undefined;
  readonly items: readonly RunProgressItem[];
  readonly summary?: string | undefined;
  readonly detail?: string | undefined;
  readonly benchmark?: RunProgressBenchmark | undefined;
  readonly href?: string | undefined;
  readonly onNavigate?: (() => SyncVoid) | undefined;
  readonly overflow?: RunProgressSubjectOverflow | undefined;
}

export interface RunProgressLane {
  readonly id: string;
  readonly title: string;
  readonly summary?: string | undefined;
  readonly plannedTotal: number;
  readonly items?: readonly RunProgressItem[] | undefined;
  readonly subjects?: readonly RunProgressSubjectRow[] | undefined;
  readonly cohorts?: readonly RunProgressCohort[] | undefined;
  readonly href?: string | undefined;
  readonly hrefLabel?: string | undefined;
  readonly onNavigate?: (() => SyncVoid) | undefined;
}

export interface RunProgressSummary {
  readonly completed: number;
  readonly errors: number;
  readonly running: number;
  readonly queued: number;
}

export interface RunProgressMapProps {
  readonly title: string;
  readonly hideTitle?: boolean | undefined;
  readonly locale?: string | undefined;
  readonly plannedTotal: number;
  readonly items?: readonly RunProgressItem[] | undefined;
  readonly cohorts?: readonly RunProgressCohort[] | undefined;
  readonly lanes?: readonly RunProgressLane[] | undefined;
  readonly summary?: RunProgressSummary | undefined;
  readonly completeSummary?: string | undefined;
  readonly emptyLabel?: string | undefined;
}

export const runProgressRegimeThresholds = {
  tilesMax: 12,
  packedMax: 96,
  maxVisibleCohorts: 6,
  maxVisiblePips: 24,
} as const;

const COMPACT_CONTAINER = '@container (max-width: 519px)';

const DEFAULT_LOCALE = 'en-US';
const DEFAULT_EMPTY_LABEL = 'No planned work items.';
const DEFAULT_LANE_LINK_LABEL = 'Open →';
const INVALID_COUNTS_LABEL = 'Invalid progress counts.';
const BENCHMARK_INSET_PERCENT = 6;
const BENCHMARK_SPAN_PERCENT = 100 - BENCHMARK_INSET_PERCENT * 2;

const activePulse = stylex.keyframes({ '0%': { opacity: 1 }, '50%': { opacity: 0.45 }, '100%': { opacity: 1 } });

const styles = stylex.create({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing.sm,
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    containerType: 'inline-size',
    fontFamily: typography.fontFamily,
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
    color: colors.ink,
    WebkitFontSmoothing: 'antialiased',
  },
  header: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minWidth: 0,
  },
  headerHidden: { justifyContent: 'flex-end', minHeight: typography.captionLineHeight },
  title: {
    margin: 0,
    fontSize: typography.inputSize,
    lineHeight: typography.bodyLineHeight,
    fontWeight: typography.strongWeight,
    color: colors.ink,
    minWidth: 0,
    overflowWrap: 'anywhere',
  },
  summaryList: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: spacing.md,
    rowGap: spacing.xxs,
    minHeight: typography.captionLineHeight,
    margin: 0,
    padding: 0,
    listStyle: 'none',
    fontFamily: typography.monoFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontVariantNumeric: 'tabular-nums',
    color: colors.muted,
  },
  summarySlot: { whiteSpace: 'nowrap' },
  summaryMuted: { color: colors.faint },
  summaryError: { color: colors.danger, fontWeight: typography.strongWeight },
  summaryRunning: { color: chartColors.series1, fontWeight: typography.mediumWeight },
  summaryDone: { color: colors.ink, fontWeight: typography.mediumWeight },
  empty: {
    margin: 0,
    paddingBlock: spacing.md,
    color: colors.muted,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
  },
  invalid: {
    margin: 0,
    paddingBlock: spacing.sm,
    color: colors.danger,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontWeight: typography.mediumWeight,
  },
  tilesGrid: {
    display: 'grid',
    gridTemplateColumns: {
      default: 'repeat(4, minmax(0, 1fr))',
      [conditions.compactText]: 'repeat(2, minmax(0, 1fr))',
    },
    gap: spacing.sm,
    margin: 0,
    padding: 0,
    listStyle: 'none',
  },
  tilesGrid1: { gridTemplateColumns: 'minmax(0, 1fr)' },
  tilesGrid2: {
    gridTemplateColumns: { default: 'repeat(2, minmax(0, 1fr))', [conditions.compactText]: 'minmax(0, 1fr)' },
  },
  tilesGrid3: {
    gridTemplateColumns: { default: 'repeat(3, minmax(0, 1fr))', [conditions.compactText]: 'minmax(0, 1fr)' },
  },
  tileItem: { minWidth: 0 },
  tileCard: {
    'display': 'flex',
    'alignItems': 'center',
    'gap': spacing.sm,
    'width': '100%',
    'minWidth': 0,
    // Fixed tile height keeps queued placeholders and materialized two-line items identical in height.
    'height': 52,
    'minHeight': 52,
    'paddingBlock': spacing.xs,
    'paddingInline': spacing.sm,
    'boxSizing': 'border-box',
    'borderWidth': 1,
    'borderStyle': 'solid',
    'borderColor': colors.line,
    'borderRadius': radii.sm,
    'backgroundColor': colors.surface,
    'color': colors.ink,
    'textDecoration': 'none',
    'transitionProperty': 'border-color, background-color',
    'transitionDuration': { default: motion.duration, [conditions.reducedMotion]: '0ms' },
    'transitionTimingFunction': motion.easing,
    'outlineStyle': 'none',
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: 1,
    },
  },
  tileLink: { 'cursor': 'pointer', ':hover': { borderColor: colors.ink } },
  tileGlyph: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    minWidth: 24,
    height: 24,
    paddingInline: spacing.xxs,
    boxSizing: 'border-box',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.sm,
    fontFamily: typography.monoFamily,
    fontSize: typography.captionSize,
    lineHeight: 1,
    fontWeight: typography.mediumWeight,
    fontVariantNumeric: 'tabular-nums',
  },
  tileText: { display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0, flex: '1 1 auto' },
  tileLabel: {
    color: colors.ink,
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
    fontWeight: typography.mediumWeight,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  tileSecondary: {
    color: colors.muted,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    minHeight: typography.captionLineHeight,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  packedGrid: {
    display: 'grid',
    gridTemplateColumns: {
      default: 'repeat(12, minmax(0, 1fr))',
      [conditions.compactText]: 'repeat(6, minmax(0, 1fr))',
    },
    gap: spacing.xs,
    margin: 0,
    padding: 0,
    listStyle: 'none',
  },
  packedCellWrap: { minWidth: 0 },
  packedSquare: {
    'display': 'flex',
    'alignItems': 'center',
    'justifyContent': 'center',
    'width': '100%',
    'height': { default: 28, [conditions.coarsePointer]: controls.coarseTarget },
    'paddingInline': spacing.xxs,
    'boxSizing': 'border-box',
    'borderWidth': 1,
    'borderStyle': 'solid',
    'borderColor': colors.line,
    'borderRadius': radii.sm,
    'backgroundColor': colors.surface,
    'color': colors.ink,
    'textDecoration': 'none',
    'fontFamily': typography.monoFamily,
    'fontSize': typography.captionSize,
    'lineHeight': 1,
    'fontWeight': typography.mediumWeight,
    'fontVariantNumeric': 'tabular-nums',
    'overflow': 'hidden',
    'transitionProperty': 'border-color, background-color',
    'transitionDuration': { default: motion.duration, [conditions.reducedMotion]: '0ms' },
    'transitionTimingFunction': motion.easing,
    'outlineStyle': 'none',
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: 1,
    },
  },
  packedInteractive: { 'cursor': 'pointer', ':hover': { borderColor: colors.ink } },
  stateQueued: {
    backgroundColor: colors.canvas,
    borderColor: colors.line,
    color: colors.faint,
    fontWeight: typography.regularWeight,
  },
  stateRunning: {
    backgroundColor: `color-mix(in srgb, ${chartColors.series1} 10%, ${colors.surface})`,
    borderColor: `color-mix(in srgb, ${chartColors.series1} 42%, ${colors.line})`,
    color: chartColors.series1,
  },
  stateRetrying: {
    backgroundColor: colors.warningSoft,
    borderColor: `color-mix(in srgb, ${colors.warning} 45%, ${colors.line})`,
    color: colors.warning,
  },
  statePositive: {
    backgroundColor: colors.accentSoft,
    borderColor: `color-mix(in srgb, ${colors.accent} 32%, ${colors.line})`,
    color: colors.accent,
    fontWeight: typography.strongWeight,
  },
  stateNegative: {
    backgroundColor: `color-mix(in srgb, ${colors.danger} 7%, ${colors.surface})`,
    borderColor: `color-mix(in srgb, ${colors.danger} 22%, ${colors.line})`,
    color: `color-mix(in srgb, ${colors.danger} 78%, ${colors.muted})`,
  },
  stateNeutral: { backgroundColor: colors.canvas, borderColor: colors.line, color: colors.muted },
  stateComplete: {
    backgroundColor: `color-mix(in srgb, ${chartColors.series1} 12%, ${colors.surface})`,
    borderColor: `color-mix(in srgb, ${chartColors.series1} 34%, ${colors.line})`,
    color: colors.ink,
  },
  stateFailed: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.danger,
    color: colors.danger,
    fontWeight: typography.boldWeight,
    boxShadow: `inset 2px 0 0 ${colors.danger}`,
  },
  stateCanceled: {
    backgroundColor: colors.surface,
    borderStyle: 'dashed',
    borderColor: colors.line,
    color: colors.faint,
    fontWeight: typography.regularWeight,
  },
  activeGlyph: {
    animationName: { default: activePulse, [conditions.reducedMotion]: 'none' },
    animationDuration: '1800ms',
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: 'infinite',
  },
  cohortsList: {
    display: 'flex',
    flexDirection: 'column',
    margin: 0,
    padding: 0,
    listStyle: 'none',
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
  },
  cohortItem: { borderBottomWidth: 1, borderBottomStyle: 'solid', borderBottomColor: colors.line, minWidth: 0 },
  cohortRow: {
    'display': 'grid',
    'gridTemplateColumns': {
      default: 'minmax(140px, 1.3fr) minmax(120px, 2fr) auto',
      [conditions.compactText]: 'minmax(0, 1fr)',
    },
    'alignItems': 'center',
    'columnGap': spacing.md,
    'rowGap': spacing.xs,
    'paddingBlock': spacing.sm,
    'paddingInline': spacing.xs,
    'color': colors.ink,
    'textDecoration': 'none',
    'boxSizing': 'border-box',
    'transitionProperty': 'background-color',
    'transitionDuration': { default: motion.duration, [conditions.reducedMotion]: '0ms' },
    'transitionTimingFunction': motion.easing,
    'outlineStyle': 'none',
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: -2,
    },
  },
  cohortLink: { 'cursor': 'pointer', ':hover': { backgroundColor: colors.canvas } },
  cohortHeading: { display: 'flex', flexDirection: 'column', minWidth: 0 },
  cohortLabel: {
    color: colors.ink,
    fontWeight: typography.mediumWeight,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  cohortSecondary: {
    color: colors.muted,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  cohortStrip: {
    display: 'flex',
    alignItems: 'stretch',
    width: '100%',
    height: 10,
    borderRadius: radii.sm,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    overflow: 'hidden',
    boxSizing: 'border-box',
  },
  stripSegment: {
    height: '100%',
    flexBasis: 0,
    flexShrink: 1,
    minWidth: 0,
    transitionProperty: 'flex-grow',
    transitionDuration: { default: motion.duration, [conditions.reducedMotion]: '0ms' },
    transitionTimingFunction: motion.easing,
  },
  stripWeight: (flexGrow: number) => ({ flexGrow }),
  stripPositive: { backgroundColor: colors.accent },
  stripNeutral: { backgroundColor: colors.faint },
  stripNegative: { backgroundColor: `color-mix(in srgb, ${colors.danger} 55%, ${colors.muted})` },
  stripComplete: { backgroundColor: chartColors.series1 },
  stripRunning: { backgroundColor: `color-mix(in srgb, ${chartColors.series1} 45%, ${colors.surface})` },
  stripQueuedSpacer: { backgroundColor: 'transparent' },
  stripError: {
    height: '100%',
    flexBasis: 'auto',
    flexShrink: 0,
    // Keep non-zero errors unmistakably visible without clipping even at 999 completed + 1 error.
    minWidth: 4,
    backgroundColor: colors.danger,
  },
  cohortCounts: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: { default: 'flex-end', [conditions.compactText]: 'flex-start' },
    alignItems: 'baseline',
    columnGap: spacing.sm,
    rowGap: spacing.xxs,
    fontFamily: typography.monoFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontVariantNumeric: 'tabular-nums',
    color: colors.muted,
    whiteSpace: 'nowrap',
  },
  cohortCountDone: { color: colors.ink, fontWeight: typography.mediumWeight },
  cohortCountError: { color: colors.danger, fontWeight: typography.strongWeight },
  cohortCountRunning: { color: chartColors.series1, fontWeight: typography.mediumWeight },
  cohortCountQueued: { color: colors.muted },
  lanesList: { display: 'flex', flexDirection: 'column', margin: 0, padding: 0, listStyle: 'none', minWidth: 0 },
  laneItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing.xs,
    minWidth: 0,
    paddingBlockStart: 0,
    paddingBlockEnd: spacing.sm,
  },
  laneDivider: {
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    paddingBlockStart: spacing.md,
  },
  laneHeader: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minWidth: 0,
  },
  laneHeadingGroup: {
    display: 'inline-flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: spacing.sm,
    rowGap: spacing.xxs,
    minWidth: 0,
  },
  laneTitle: {
    margin: 0,
    color: colors.ink,
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
    fontWeight: typography.strongWeight,
    overflowWrap: 'anywhere',
  },
  laneSummary: {
    color: colors.muted,
    fontFamily: typography.monoFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
  },
  laneLink: {
    'color': colors.muted,
    'fontSize': typography.captionSize,
    'lineHeight': typography.captionLineHeight,
    'fontWeight': typography.mediumWeight,
    'textDecoration': 'none',
    'whiteSpace': 'nowrap',
    'outlineStyle': 'none',
    ':hover': { color: colors.ink, textDecoration: 'underline' },
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: 2,
      borderRadius: radii.sm,
    },
  },
  subjectsList: { display: 'flex', flexDirection: 'column', margin: 0, padding: 0, listStyle: 'none', minWidth: 0 },
  subjectItem: { minWidth: 0 },
  subjectItemDivider: { borderTopWidth: 1, borderTopStyle: 'solid', borderTopColor: colors.line },
  subjectRow: {
    display: 'grid',
    gridTemplateColumns: {
      default: 'minmax(130px, 200px) minmax(0, 1fr) auto',
      [COMPACT_CONTAINER]: 'minmax(0, 1fr) auto',
    },
    alignItems: 'center',
    columnGap: spacing.md,
    rowGap: spacing.xxs,
    minHeight: 30,
    paddingBlock: spacing.xxs,
    boxSizing: 'border-box',
  },
  subjectIdentity: {
    display: 'flex',
    alignItems: 'baseline',
    gap: spacing.xs,
    minWidth: 0,
    gridColumn: { default: 'auto', [COMPACT_CONTAINER]: '1 / 2' },
    gridRow: { default: 'auto', [COMPACT_CONTAINER]: '1' },
  },
  subjectLabel: {
    color: colors.ink,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontWeight: typography.mediumWeight,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  subjectLabelLink: {
    'color': colors.ink,
    'fontSize': typography.captionSize,
    'lineHeight': typography.captionLineHeight,
    'fontWeight': typography.mediumWeight,
    'textDecoration': 'none',
    'overflow': 'hidden',
    'textOverflow': 'ellipsis',
    'whiteSpace': 'nowrap',
    'outlineStyle': 'none',
    ':hover': { textDecoration: 'underline' },
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: 2,
      borderRadius: radii.sm,
    },
  },
  subjectSecondary: {
    color: colors.muted,
    fontSize: '11px',
    lineHeight: typography.captionLineHeight,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  subjectPipsSlot: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing.xs,
    minWidth: 0,
    gridColumn: { default: 'auto', [COMPACT_CONTAINER]: '1 / -1' },
    gridRow: { default: 'auto', [COMPACT_CONTAINER]: '2' },
  },
  microPipsList: {
    display: 'inline-flex',
    flexWrap: 'nowrap',
    alignItems: 'center',
    gap: 0,
    margin: 0,
    padding: 0,
    listStyle: 'none',
    minWidth: 0,
  },
  microPipWrap: { display: 'inline-flex', alignItems: 'center', flexShrink: 0 },
  microPipGroupGap: { marginInlineStart: 6 },
  microPipHit: {
    'display': 'inline-flex',
    'alignItems': 'center',
    'justifyContent': 'center',
    'boxSizing': 'border-box',
    'width': 12,
    'height': 24,
    'paddingBlock': 4,
    'paddingInline': 2,
    'textDecoration': 'none',
    'outlineStyle': 'none',
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: 0,
      borderRadius: radii.sm,
    },
  },
  microPipLink: { cursor: 'pointer' },
  microPipVisual: {
    display: 'block',
    boxSizing: 'border-box',
    width: 8,
    height: 16,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: 2,
    backgroundColor: colors.surface,
    transitionProperty: 'border-color, transform',
    transitionDuration: { default: motion.duration, [conditions.reducedMotion]: '0ms' },
    transitionTimingFunction: motion.easing,
  },
  microPipNumericAbove: {
    backgroundColor: `color-mix(in srgb, ${chartColors.positive} 28%, ${colors.surface})`,
    borderColor: `color-mix(in srgb, ${chartColors.positive} 58%, ${colors.line})`,
  },
  microPipNumericAverage: { backgroundColor: colors.canvas, borderColor: colors.line },
  microPipNumericBelow: {
    backgroundColor: `color-mix(in srgb, ${chartColors.negative} 24%, ${colors.surface})`,
    borderColor: `color-mix(in srgb, ${chartColors.negative} 54%, ${colors.line})`,
  },
  subjectOverflowBar: {
    'display': 'flex',
    'alignItems': 'stretch',
    'width': '100%',
    'minWidth': 0,
    'height': 10,
    'borderRadius': radii.sm,
    'backgroundColor': colors.canvas,
    'borderWidth': 1,
    'borderStyle': 'solid',
    'borderColor': colors.line,
    'overflow': 'hidden',
    'boxSizing': 'border-box',
    'outlineStyle': 'none',
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: 1,
    },
  },
  subjectOverflowCount: {
    color: colors.muted,
    fontFamily: typography.monoFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  },
  subjectTrailing: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    minWidth: 0,
    gridColumn: { default: 'auto', [COMPACT_CONTAINER]: '2 / 3' },
    gridRow: { default: 'auto', [COMPACT_CONTAINER]: '1' },
    fontFamily: typography.monoFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
  },
  subjectSummary: { color: colors.muted, fontWeight: typography.mediumWeight },
  benchmarkWrap: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs, flexShrink: 0 },
  benchmarkTrack: { position: 'relative', display: 'inline-block', width: 72, height: 14, flexShrink: 0 },
  benchmarkRail: {
    position: 'absolute',
    insetInlineStart: `${BENCHMARK_INSET_PERCENT}%`,
    insetInlineEnd: `${BENCHMARK_INSET_PERCENT}%`,
    insetBlockStart: '50%',
    height: 1,
    transform: 'translateY(-50%)',
    backgroundColor: colors.line,
  },
  benchmarkBaseline: {
    position: 'absolute',
    insetBlockStart: '50%',
    width: 1.5,
    height: 10,
    transform: 'translate(-50%, -50%)',
    backgroundColor: colors.muted,
  },
  benchmarkDot: {
    position: 'absolute',
    insetBlockStart: '50%',
    width: 6,
    height: 6,
    borderRadius: '50%',
    transform: 'translate(-50%, -50%)',
    boxShadow: `0 0 0 1.5px ${colors.surface}`,
  },
  benchmarkDotPositive: { backgroundColor: chartColors.positive },
  benchmarkDotNegative: { backgroundColor: chartColors.negative },
  benchmarkDotNeutral: { backgroundColor: colors.ink },
  benchmarkDelta: { fontWeight: typography.mediumWeight },
  benchmarkDeltaPositive: { color: chartColors.positive },
  benchmarkDeltaNegative: { color: chartColors.negative },
  benchmarkDeltaNeutral: { color: colors.muted },
  benchmarkRank: { color: colors.muted },
  benchmarkLeft: (pct: string) => ({ insetInlineStart: pct }),
});

const itemStateLabel: Readonly<Record<RunProgressItemState, string>> = {
  queued: 'Queued',
  running: 'Running',
  retrying: 'Retrying',
  positive: 'Positive',
  negative: 'Negative',
  neutral: 'Neutral',
  complete: 'Complete',
  failed: 'Failed',
  canceled: 'Canceled',
};

const defaultItemGlyph: Readonly<Record<RunProgressItemState, string>> = {
  queued: '○',
  running: '●',
  retrying: '↻',
  positive: 'W',
  negative: 'L',
  neutral: 'D',
  complete: '✓',
  failed: '×',
  canceled: '—',
};

const itemStateStyles: Readonly<Record<RunProgressItemState, stylex.StyleXStyles>> = {
  queued: styles.stateQueued,
  running: styles.stateRunning,
  retrying: styles.stateRetrying,
  positive: styles.statePositive,
  negative: styles.stateNegative,
  neutral: styles.stateNeutral,
  complete: styles.stateComplete,
  failed: styles.stateFailed,
  canceled: styles.stateCanceled,
};

const numericToneStyles: Readonly<Record<RunProgressNumericTone, stylex.StyleXStyles>> = {
  above: styles.microPipNumericAbove,
  average: styles.microPipNumericAverage,
  below: styles.microPipNumericBelow,
};

function itemHoverContent(item: RunProgressItem, subject?: RunProgressSubjectRow): FloatingHoverContent {
  const primary = item.tooltipTitle ?? (subject !== undefined ? `${subject.label} · ${item.label}` : item.label);

  if (item.tooltipDetail !== undefined) {
    return { primary, secondary: item.tooltipDetail };
  }

  const detailParts: string[] = [itemStateLabel[item.state]];

  if (item.secondary !== undefined && item.secondary.length > 0) {
    detailParts.push(item.secondary);
  }

  if (item.detail !== undefined && item.detail.length > 0) {
    detailParts.push(item.detail);
  }

  return { primary, secondary: detailParts.join(' · ') };
}

function summarizeSubjectItems(
  items: readonly RunProgressItem[],
  locale: string,
): {
  readonly positive: number;
  readonly neutral: number;
  readonly negative: number;
  readonly complete: number;
  readonly errors: number;
  readonly running: number;
  readonly queued: number;
  readonly total: number;
  readonly summaryText: string;
} {
  let positive = 0;
  let neutral = 0;
  let negative = 0;
  let complete = 0;
  let errors = 0;
  let running = 0;
  let queued = 0;

  for (const item of items) {
    switch (item.state) {
      case 'positive':
        positive += 1;
        break;
      case 'neutral':
        neutral += 1;
        break;
      case 'negative':
        negative += 1;
        break;
      case 'complete':
        complete += 1;
        break;
      case 'failed':
        errors += 1;
        break;
      case 'running':
      case 'retrying':
        running += 1;
        break;
      case 'queued':
      case 'canceled':
        queued += 1;
        break;
    }
  }

  const parts: string[] = [];
  const hasOutcomes = positive > 0 || neutral > 0 || negative > 0;

  if (hasOutcomes) {
    parts.push(`${formatCount(positive, locale)}W`);

    if (neutral > 0) {
      parts.push(`${formatCount(neutral, locale)}D`);
    }

    parts.push(`${formatCount(negative, locale)}L`);
  } else if (complete > 0) {
    parts.push(`${formatCount(complete, locale)} / ${formatCount(items.length, locale)} complete`);
  }

  if (running > 0) {
    parts.push(`${formatCount(running, locale)} active`);
  }

  if (errors > 0) {
    parts.push(`${formatCount(errors, locale)} ${errors === 1 ? 'error' : 'errors'}`);
  }

  if (queued > 0) {
    parts.push(`${formatCount(queued, locale)} queued`);
  }

  return {
    positive,
    neutral,
    negative,
    complete,
    errors,
    running,
    queued,
    total: Math.max(items.length, 1),
    summaryText: parts.join(' · '),
  };
}

/**
 * Selects the scale regime purely from the run's planned size so layout geometry stays fixed from start to finish.
 */
export function resolveRunProgressRegime(plannedTotal: number): RunProgressRegime {
  if (plannedTotal <= runProgressRegimeThresholds.tilesMax) {
    return 'tiles';
  }

  if (plannedTotal <= runProgressRegimeThresholds.packedMax) {
    return 'packed';
  }

  return 'cohorts';
}

function isValidCount(value: number | undefined): boolean {
  return value === undefined || (Number.isFinite(value) && value >= 0);
}

function isCohortValid(cohort: RunProgressCohort): boolean {
  return (
    isValidCount(cohort.planned) &&
    isValidCount(cohort.completed) &&
    isValidCount(cohort.errors) &&
    isValidCount(cohort.running) &&
    isValidCount(cohort.queued) &&
    isValidCount(cohort.positive) &&
    isValidCount(cohort.negative) &&
    isValidCount(cohort.neutral)
  );
}

function isLaneValid(lane: RunProgressLane): boolean {
  if (!isValidCount(lane.plannedTotal)) {
    return false;
  }

  if (lane.cohorts !== undefined && lane.cohorts.some((cohort) => !isCohortValid(cohort))) {
    return false;
  }

  return true;
}

function hasValidInputs(
  plannedTotal: number,
  summary: RunProgressSummary | undefined,
  cohorts: readonly RunProgressCohort[] | undefined,
  lanes: readonly RunProgressLane[] | undefined,
): boolean {
  if (!isValidCount(plannedTotal)) {
    return false;
  }

  if (
    summary !== undefined &&
    (!isValidCount(summary.completed) ||
      !isValidCount(summary.errors) ||
      !isValidCount(summary.running) ||
      !isValidCount(summary.queued))
  ) {
    return false;
  }

  if (cohorts !== undefined && cohorts.some((cohort) => !isCohortValid(cohort))) {
    return false;
  }

  if (lanes !== undefined && lanes.some((lane) => !isLaneValid(lane))) {
    return false;
  }

  return true;
}

function formatCount(value: number, locale: string): string {
  return new Intl.NumberFormat(locale).format(Math.max(0, Math.round(value)));
}

function itemReadout(item: RunProgressItem): string {
  const parts = [item.label];

  if (item.secondary !== undefined && item.secondary.length > 0) {
    parts.push(item.secondary);
  }

  parts.push(
    item.shortLabel !== undefined ? `${itemStateLabel[item.state]} (${item.shortLabel})` : itemStateLabel[item.state],
  );

  if (item.detail !== undefined && item.detail.length > 0) {
    parts.push(item.detail);
  }

  return parts.join(' · ');
}

function subjectItemReadout(subject: RunProgressSubjectRow, item: RunProgressItem): string {
  const base = `${subject.label} · ${itemReadout(item)}`;

  if (subject.detail !== undefined && subject.detail.length > 0 && !base.includes(subject.detail)) {
    return `${base} · ${subject.detail}`;
  }

  return base;
}

function aggregateItemsCohort(
  items: readonly RunProgressItem[],
  effectiveTotal: number,
  label: string,
): RunProgressCohort {
  let completed = 0;
  let positive = 0;
  let negative = 0;
  let neutral = 0;
  let errors = 0;
  let running = 0;
  let queued = 0;

  for (const item of items) {
    switch (item.state) {
      case 'positive':
        completed += 1;
        positive += 1;
        break;
      case 'negative':
        completed += 1;
        negative += 1;
        break;
      case 'neutral':
        completed += 1;
        neutral += 1;
        break;
      case 'complete':
        completed += 1;
        break;
      case 'failed':
        errors += 1;
        break;
      case 'running':
      case 'retrying':
        running += 1;
        break;
      case 'queued':
        queued += 1;
        break;
      case 'canceled':
        break;
    }
  }

  const accounted = completed + errors + running + queued;
  const unmaterialized = Math.max(0, effectiveTotal - Math.max(items.length, accounted));
  const hasOutcomes = positive > 0 || negative > 0 || neutral > 0;

  return {
    id: 'all-jobs',
    label: label.length > 0 ? label : 'All jobs',
    planned: effectiveTotal,
    completed,
    errors,
    running,
    queued: queued + unmaterialized,
    ...(hasOutcomes ? { positive, negative, neutral } : {}),
  };
}

function deriveLaneTotals(lane: RunProgressLane): {
  readonly effectiveTotal: number;
  readonly totals: RunProgressSummary;
} {
  if (lane.subjects !== undefined && lane.subjects.length > 0) {
    const allItems = lane.subjects.flatMap((subject) => subject.items);
    const effectiveTotal = Math.max(Math.round(lane.plannedTotal), allItems.length);
    const aggregate = aggregateItemsCohort(allItems, effectiveTotal, lane.title);

    return {
      effectiveTotal,
      totals: {
        completed: aggregate.completed,
        errors: aggregate.errors,
        running: aggregate.running,
        queued: aggregate.queued,
      },
    };
  }

  if (lane.cohorts !== undefined && lane.cohorts.length > 0) {
    const cohortPlannedSum = lane.cohorts.reduce((acc, cohort) => acc + Math.round(cohort.planned), 0);
    const effectiveTotal = Math.max(Math.round(lane.plannedTotal), cohortPlannedSum);
    const totals = lane.cohorts.reduce<RunProgressSummary>(
      (acc, cohort) => ({
        completed: acc.completed + Math.round(cohort.completed),
        errors: acc.errors + Math.round(cohort.errors),
        running: acc.running + Math.round(cohort.running),
        queued: acc.queued + Math.round(cohort.queued),
      }),
      { completed: 0, errors: 0, running: 0, queued: 0 },
    );

    return { effectiveTotal, totals };
  }

  const laneItems = lane.items ?? [];
  const effectiveTotal = Math.max(Math.round(lane.plannedTotal), laneItems.length);

  if (laneItems.length > 0) {
    const aggregate = aggregateItemsCohort(laneItems, effectiveTotal, lane.title);

    return {
      effectiveTotal,
      totals: {
        completed: aggregate.completed,
        errors: aggregate.errors,
        running: aggregate.running,
        queued: aggregate.queued,
      },
    };
  }

  return { effectiveTotal, totals: { completed: 0, errors: 0, running: 0, queued: Math.max(0, effectiveTotal) } };
}

function deriveSummary(
  summary: RunProgressSummary | undefined,
  items: readonly RunProgressItem[] | undefined,
  cohorts: readonly RunProgressCohort[] | undefined,
  effectiveTotal: number,
): RunProgressSummary {
  if (summary !== undefined) {
    return {
      completed: Math.round(summary.completed),
      errors: Math.round(summary.errors),
      running: Math.round(summary.running),
      queued: Math.round(summary.queued),
    };
  }

  if (cohorts !== undefined && cohorts.length > 0) {
    return cohorts.reduce<RunProgressSummary>(
      (acc, cohort) => ({
        completed: acc.completed + Math.round(cohort.completed),
        errors: acc.errors + Math.round(cohort.errors),
        running: acc.running + Math.round(cohort.running),
        queued: acc.queued + Math.round(cohort.queued),
      }),
      { completed: 0, errors: 0, running: 0, queued: 0 },
    );
  }

  if (items !== undefined && items.length > 0) {
    const aggregate = aggregateItemsCohort(items, effectiveTotal, 'All jobs');

    return {
      completed: aggregate.completed,
      errors: aggregate.errors,
      running: aggregate.running,
      queued: aggregate.queued,
    };
  }

  return { completed: 0, errors: 0, running: 0, queued: Math.max(0, effectiveTotal) };
}

function handleLinkClick(event: MouseEvent<HTMLAnchorElement>, onNavigate: (() => SyncVoid) | undefined): void {
  if (onNavigate !== undefined && isCurrentPageClick(event)) {
    event.preventDefault();
    onNavigate();
  }
}

function buildItemSlots(
  items: readonly RunProgressItem[] | undefined,
  effectiveTotal: number,
): readonly RunProgressItem[] {
  const supplied = items ?? [];
  const targetCount = Math.max(effectiveTotal, supplied.length);

  if (supplied.length >= targetCount) {
    return supplied;
  }

  const padded: RunProgressItem[] = [...supplied];

  for (let index = supplied.length; index < targetCount; index += 1) {
    padded.push({ id: `planned-slot-${index + 1}`, label: `Job ${index + 1}`, state: 'queued' });
  }

  return padded;
}

function tileColumnStyle(count: number): stylex.StyleXStyles | undefined {
  if (count <= 1) {
    return styles.tilesGrid1;
  }

  if (count === 2) {
    return styles.tilesGrid2;
  }

  if (count === 3) {
    return styles.tilesGrid3;
  }

  return undefined;
}

function clampUnit(ratio: number): number {
  return Math.min(Math.max(ratio, 0), 1);
}

function resolveBenchmarkTrackPercent(value: number, min: number, max: number): number {
  const span = max - min;

  if (!Number.isFinite(span) || span <= 0) {
    return 50;
  }

  return BENCHMARK_INSET_PERCENT + clampUnit((value - min) / span) * BENCHMARK_SPAN_PERCENT;
}

function formatBenchmarkValue(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
}

function SubjectBenchmarkTrack({
  benchmark,
  locale,
}: {
  readonly benchmark: RunProgressBenchmark;
  readonly locale: string;
}): ReactNode {
  const isValid =
    Number.isFinite(benchmark.value) &&
    Number.isFinite(benchmark.min) &&
    Number.isFinite(benchmark.max) &&
    Number.isFinite(benchmark.baseline) &&
    benchmark.min <= benchmark.max;

  if (!isValid) {
    return null;
  }

  const direction: 'positive' | 'negative' | 'neutral' =
    benchmark.min === benchmark.max || benchmark.value === benchmark.baseline
      ? 'neutral'
      : benchmark.value > benchmark.baseline
        ? 'positive'
        : 'negative';
  const baselinePct = resolveBenchmarkTrackPercent(benchmark.baseline, benchmark.min, benchmark.max);
  const valuePct = resolveBenchmarkTrackPercent(benchmark.value, benchmark.min, benchmark.max);
  const dotStyle =
    direction === 'positive'
      ? styles.benchmarkDotPositive
      : direction === 'negative'
        ? styles.benchmarkDotNegative
        : styles.benchmarkDotNeutral;
  const deltaStyle =
    direction === 'positive'
      ? styles.benchmarkDeltaPositive
      : direction === 'negative'
        ? styles.benchmarkDeltaNegative
        : styles.benchmarkDeltaNeutral;

  const hasDelta = benchmark.deltaLabel !== undefined && benchmark.deltaLabel.length > 0;
  const hasRank = benchmark.rankLabel !== undefined && benchmark.rankLabel.length > 0;
  const generatedParts = [
    `Benchmark ${formatBenchmarkValue(benchmark.value, locale)}`,
    `baseline ${formatBenchmarkValue(benchmark.baseline, locale)}`,
    `range ${formatBenchmarkValue(benchmark.min, locale)} to ${formatBenchmarkValue(benchmark.max, locale)}`,
  ];

  if (hasDelta && benchmark.deltaLabel !== undefined) {
    generatedParts.push(benchmark.deltaLabel);
  }

  if (hasRank && benchmark.rankLabel !== undefined) {
    generatedParts.push(benchmark.rankLabel);
  }

  const accessibleLabel =
    benchmark.ariaLabel !== undefined && benchmark.ariaLabel.length > 0
      ? benchmark.ariaLabel
      : generatedParts.join(', ');

  return (
    <span data-subject-benchmark="" title={accessibleLabel} {...stylex.props(styles.benchmarkWrap)}>
      <span aria-hidden {...stylex.props(styles.benchmarkWrap)}>
        <span data-benchmark-track="" {...stylex.props(styles.benchmarkTrack)}>
          <span {...stylex.props(styles.benchmarkRail)} />
          <span {...stylex.props(styles.benchmarkBaseline, styles.benchmarkLeft(`${baselinePct}%`))} />
          <span
            data-benchmark-direction={direction}
            {...stylex.props(styles.benchmarkDot, dotStyle, styles.benchmarkLeft(`${valuePct}%`))}
          />
        </span>
        {hasDelta && <span {...stylex.props(styles.benchmarkDelta, deltaStyle)}>{benchmark.deltaLabel}</span>}
        {hasRank && <span {...stylex.props(styles.benchmarkRank)}>{benchmark.rankLabel}</span>}
      </span>
      <span data-subject-benchmark-sr="" {...stylex.props(accessibility.hidden)}>
        {accessibleLabel}
      </span>
    </span>
  );
}

function RunProgressTilesBody({
  title,
  slots,
  readoutId,
  readoutText,
  setInspectedId,
  hover,
}: {
  readonly title: string;
  readonly slots: readonly RunProgressItem[];
  readonly readoutId: string;
  readonly readoutText: string;
  readonly setInspectedId: (updater: string | null | ((current: string | null) => string | null)) => void;
  readonly hover: FloatingHoverController;
}): ReactNode {
  return (
    <>
      <ol
        aria-label={title}
        aria-describedby={readoutId}
        data-run-progress-tiles=""
        {...stylex.props(styles.tilesGrid, tileColumnStyle(slots.length))}
      >
        {slots.map((item) => {
          const glyph = item.shortLabel ?? defaultItemGlyph[item.state];
          const isActive = item.state === 'running' || item.state === 'retrying';
          const accessibleLabel = itemReadout(item);
          const hoverContent = itemHoverContent(item);
          const inner = (
            <>
              <span aria-hidden {...stylex.props(styles.tileGlyph, itemStateStyles[item.state])}>
                <span {...stylex.props(isActive && styles.activeGlyph)}>{glyph}</span>
              </span>
              <span {...stylex.props(styles.tileText)}>
                <span title={item.label} {...stylex.props(styles.tileLabel)}>
                  {item.label}
                </span>
                <span title={item.secondary} {...stylex.props(styles.tileSecondary)}>
                  {item.secondary ?? '\u00A0'}
                </span>
              </span>
              <span {...stylex.props(accessibility.hidden)}>{`, ${itemStateLabel[item.state]}`}</span>
            </>
          );

          return (
            <li key={item.id} data-item-id={item.id} data-item-state={item.state} {...stylex.props(styles.tileItem)}>
              {item.href !== undefined ? (
                <a
                  href={item.href}
                  aria-label={accessibleLabel}
                  onFocus={(event) => {
                    setInspectedId(item.id);
                    hover.show(event.currentTarget, hoverContent);
                  }}
                  onBlur={() => {
                    setInspectedId((current) => (current === item.id ? null : current));
                    hover.scheduleHide();
                  }}
                  onMouseEnter={(event) => {
                    setInspectedId(item.id);
                    hover.show(event.currentTarget, hoverContent);
                  }}
                  onMouseLeave={() => {
                    setInspectedId((current) => (current === item.id ? null : current));
                    hover.scheduleHide();
                  }}
                  onClick={(event) => handleLinkClick(event, item.onNavigate)}
                  {...stylex.props(styles.tileCard, styles.tileLink)}
                >
                  {inner}
                </a>
              ) : (
                <div
                  tabIndex={0}
                  onFocus={(event) => {
                    setInspectedId(item.id);
                    hover.show(event.currentTarget, hoverContent);
                  }}
                  onBlur={() => {
                    setInspectedId((current) => (current === item.id ? null : current));
                    hover.scheduleHide();
                  }}
                  onMouseEnter={(event) => {
                    setInspectedId(item.id);
                    hover.show(event.currentTarget, hoverContent);
                  }}
                  onMouseLeave={() => {
                    setInspectedId((current) => (current === item.id ? null : current));
                    hover.scheduleHide();
                  }}
                  {...stylex.props(styles.tileCard)}
                >
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p id={readoutId} data-run-progress-readout="" {...stylex.props(accessibility.hidden)}>
        {readoutText}
      </p>
    </>
  );
}

function RunProgressPackedBody({
  title,
  slots,
  readoutId,
  readoutText,
  setInspectedId,
  hover,
}: {
  readonly title: string;
  readonly slots: readonly RunProgressItem[];
  readonly readoutId: string;
  readonly readoutText: string;
  readonly setInspectedId: (updater: string | null | ((current: string | null) => string | null)) => void;
  readonly hover: FloatingHoverController;
}): ReactNode {
  return (
    <>
      <ol
        aria-label={title}
        aria-describedby={readoutId}
        data-run-progress-packed=""
        {...stylex.props(styles.packedGrid)}
      >
        {slots.map((item) => {
          const glyph = item.shortLabel ?? defaultItemGlyph[item.state];
          const isActive = item.state === 'running' || item.state === 'retrying';
          const accessibleLabel = itemReadout(item);
          const hoverContent = itemHoverContent(item);
          const glyphNode = (
            <span aria-hidden {...stylex.props(isActive && styles.activeGlyph)}>
              {glyph}
            </span>
          );

          return (
            <li
              key={item.id}
              data-item-id={item.id}
              data-item-state={item.state}
              {...stylex.props(styles.packedCellWrap)}
            >
              {item.href !== undefined ? (
                <a
                  href={item.href}
                  aria-label={accessibleLabel}
                  onFocus={(event) => {
                    setInspectedId(item.id);
                    hover.show(event.currentTarget, hoverContent);
                  }}
                  onBlur={() => {
                    setInspectedId((current) => (current === item.id ? null : current));
                    hover.scheduleHide();
                  }}
                  onMouseEnter={(event) => {
                    setInspectedId(item.id);
                    hover.show(event.currentTarget, hoverContent);
                  }}
                  onMouseLeave={() => {
                    setInspectedId((current) => (current === item.id ? null : current));
                    hover.scheduleHide();
                  }}
                  onClick={(event) => handleLinkClick(event, item.onNavigate)}
                  {...stylex.props(styles.packedSquare, itemStateStyles[item.state], styles.packedInteractive)}
                >
                  {glyphNode}
                </a>
              ) : (
                <div
                  role="img"
                  tabIndex={0}
                  aria-label={accessibleLabel}
                  onFocus={(event) => {
                    setInspectedId(item.id);
                    hover.show(event.currentTarget, hoverContent);
                  }}
                  onBlur={() => {
                    setInspectedId((current) => (current === item.id ? null : current));
                    hover.scheduleHide();
                  }}
                  onMouseEnter={(event) => {
                    setInspectedId(item.id);
                    hover.show(event.currentTarget, hoverContent);
                  }}
                  onMouseLeave={() => {
                    setInspectedId((current) => (current === item.id ? null : current));
                    hover.scheduleHide();
                  }}
                  {...stylex.props(styles.packedSquare, itemStateStyles[item.state])}
                >
                  {glyphNode}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p id={readoutId} data-run-progress-readout="" {...stylex.props(accessibility.hidden)}>
        {readoutText}
      </p>
    </>
  );
}

function RunProgressCohortsList({
  title,
  cohorts,
  locale,
}: {
  readonly title: string;
  readonly cohorts: readonly RunProgressCohort[];
  readonly locale: string;
}): ReactNode {
  return (
    <ol aria-label={title} data-run-progress-cohorts="" {...stylex.props(styles.cohortsList)}>
      {cohorts.map((cohort) => {
        const completed = Math.round(cohort.completed);
        const errors = Math.round(cohort.errors);
        const running = Math.round(cohort.running);
        const queued = Math.round(cohort.queued);
        const planned = Math.round(cohort.planned);
        const total = Math.max(planned, completed + errors + running + queued, 1);
        const hasOutcomeSplit =
          cohort.positive !== undefined || cohort.negative !== undefined || cohort.neutral !== undefined;
        const positive = Math.round(cohort.positive ?? 0);
        const neutral = Math.round(cohort.neutral ?? 0);
        const negative = Math.round(cohort.negative ?? 0);
        const unattributedDone = hasOutcomeSplit ? Math.max(0, completed - positive - neutral - negative) : completed;
        const remainder = Math.max(0, total - completed - errors - running);

        const rowContent = (
          <>
            <div {...stylex.props(styles.cohortHeading)}>
              <span title={cohort.label} {...stylex.props(styles.cohortLabel)}>
                {cohort.label}
              </span>
              {cohort.secondary !== undefined && (
                <span title={cohort.secondary} {...stylex.props(styles.cohortSecondary)}>
                  {cohort.secondary}
                </span>
              )}
            </div>
            <div aria-hidden data-cohort-strip="" {...stylex.props(styles.cohortStrip)}>
              {hasOutcomeSplit ? (
                <>
                  {positive > 0 && (
                    <span {...stylex.props(styles.stripSegment, styles.stripPositive, styles.stripWeight(positive))} />
                  )}
                  {neutral > 0 && (
                    <span {...stylex.props(styles.stripSegment, styles.stripNeutral, styles.stripWeight(neutral))} />
                  )}
                  {negative > 0 && (
                    <span {...stylex.props(styles.stripSegment, styles.stripNegative, styles.stripWeight(negative))} />
                  )}
                  {unattributedDone > 0 && (
                    <span
                      {...stylex.props(styles.stripSegment, styles.stripComplete, styles.stripWeight(unattributedDone))}
                    />
                  )}
                </>
              ) : (
                completed > 0 && (
                  <span {...stylex.props(styles.stripSegment, styles.stripComplete, styles.stripWeight(completed))} />
                )
              )}
              {errors > 0 && (
                <span data-cohort-error-segment="" {...stylex.props(styles.stripError, styles.stripWeight(errors))} />
              )}
              {running > 0 && (
                <span {...stylex.props(styles.stripSegment, styles.stripRunning, styles.stripWeight(running))} />
              )}
              {remainder > 0 && (
                <span {...stylex.props(styles.stripSegment, styles.stripQueuedSpacer, styles.stripWeight(remainder))} />
              )}
            </div>
            <div {...stylex.props(styles.cohortCounts)}>
              <span {...stylex.props(styles.cohortCountDone)}>{formatCount(completed, locale)} done</span>
              {errors > 0 && (
                <span data-cohort-error-count="" {...stylex.props(styles.cohortCountError)}>
                  {formatCount(errors, locale)} {errors === 1 ? 'error' : 'errors'}
                </span>
              )}
              {running > 0 && (
                <span {...stylex.props(styles.cohortCountRunning)}>{formatCount(running, locale)} active</span>
              )}
              {queued > 0 && (
                <span {...stylex.props(styles.cohortCountQueued)}>{formatCount(queued, locale)} queued</span>
              )}
            </div>
          </>
        );

        return (
          <li key={cohort.id} data-cohort-id={cohort.id} {...stylex.props(styles.cohortItem)}>
            {cohort.href !== undefined ? (
              <a
                href={cohort.href}
                onClick={(event) => handleLinkClick(event, cohort.onNavigate)}
                {...stylex.props(styles.cohortRow, styles.cohortLink)}
              >
                {rowContent}
              </a>
            ) : (
              <div {...stylex.props(styles.cohortRow)}>{rowContent}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function SubjectOverflowBar({
  subject,
  locale,
  hover,
  onInspect,
  onLeaveInspect,
}: {
  readonly subject: RunProgressSubjectRow;
  readonly locale: string;
  readonly hover: FloatingHoverController;
  readonly onInspect: () => void;
  readonly onLeaveInspect: () => void;
}): ReactNode {
  const counts = summarizeSubjectItems(subject.items, locale);
  const hoverContent: FloatingHoverContent = {
    primary: subject.label,
    secondary: counts.summaryText || `${formatCount(subject.items.length, locale)} items`,
  };
  const accessibleLabel =
    counts.summaryText.length > 0 ? `${subject.label} · ${counts.summaryText}` : `${subject.label} items`;

  return (
    <div
      role="img"
      tabIndex={0}
      aria-label={accessibleLabel}
      data-subject-overflow-bar=""
      onFocus={(event) => {
        onInspect();
        hover.show(event.currentTarget, hoverContent);
      }}
      onBlur={() => {
        onLeaveInspect();
        hover.scheduleHide();
      }}
      onMouseEnter={(event) => {
        onInspect();
        hover.show(event.currentTarget, hoverContent);
      }}
      onMouseLeave={() => {
        onLeaveInspect();
        hover.scheduleHide();
      }}
      {...stylex.props(styles.subjectOverflowBar)}
    >
      {counts.positive > 0 && (
        <span {...stylex.props(styles.stripSegment, styles.stripPositive, styles.stripWeight(counts.positive))} />
      )}
      {counts.neutral > 0 && (
        <span {...stylex.props(styles.stripSegment, styles.stripNeutral, styles.stripWeight(counts.neutral))} />
      )}
      {counts.negative > 0 && (
        <span {...stylex.props(styles.stripSegment, styles.stripNegative, styles.stripWeight(counts.negative))} />
      )}
      {counts.complete > 0 && (
        <span {...stylex.props(styles.stripSegment, styles.stripComplete, styles.stripWeight(counts.complete))} />
      )}
      {counts.errors > 0 && (
        <span
          data-subject-overflow-error-segment=""
          {...stylex.props(styles.stripError, styles.stripWeight(counts.errors))}
        />
      )}
      {counts.running > 0 && (
        <span {...stylex.props(styles.stripSegment, styles.stripRunning, styles.stripWeight(counts.running))} />
      )}
      {counts.queued > 0 && (
        <span {...stylex.props(styles.stripSegment, styles.stripQueuedSpacer, styles.stripWeight(counts.queued))} />
      )}
    </div>
  );
}

function RunProgressLaneView({
  lane,
  index,
  locale,
  emptyLabel,
  hover,
}: {
  readonly lane: RunProgressLane;
  readonly index: number;
  readonly locale: string;
  readonly emptyLabel: string;
  readonly hover: FloatingHoverController;
}): ReactNode {
  const laneReadoutId = useId();
  const [inspectedKey, setInspectedKey] = useState<string | null>(null);

  const hasSubjects = lane.subjects !== undefined && lane.subjects.length > 0;
  const hasCohorts = lane.cohorts !== undefined && lane.cohorts.length > 0;
  const { effectiveTotal } = deriveLaneTotals(lane);
  const laneRegime = resolveRunProgressRegime(effectiveTotal);

  let bodyNode: ReactNode;

  if (hasSubjects && lane.subjects !== undefined) {
    const readoutLookup = new Map<string, string>();

    for (const subject of lane.subjects) {
      const overflowSummary = summarizeSubjectItems(subject.items, locale).summaryText;

      readoutLookup.set(
        `${subject.id}\0__overflow__`,
        overflowSummary.length > 0 ? `${subject.label} · ${overflowSummary}` : subject.label,
      );

      for (const item of subject.items) {
        readoutLookup.set(`${subject.id}\0${item.id}`, subjectItemReadout(subject, item));
      }
    }

    const readoutText = inspectedKey !== null ? (readoutLookup.get(inspectedKey) ?? '') : '';

    bodyNode = (
      <>
        <ol
          aria-label={lane.title}
          aria-describedby={laneReadoutId}
          data-lane-subjects=""
          {...stylex.props(styles.subjectsList)}
        >
          {lane.subjects.map((subject, subjectIndex) => {
            const hasTrailing =
              subject.benchmark !== undefined || (subject.summary !== undefined && subject.summary.length > 0);
            const exceedsMaxPips = subject.items.length > runProgressRegimeThresholds.maxVisiblePips;
            const overflowMode: RunProgressSubjectOverflow = subject.overflow ?? 'bar';
            const useOverflowBar = exceedsMaxPips && overflowMode === 'bar';
            const visibleItems =
              exceedsMaxPips && overflowMode === 'recent'
                ? subject.items.slice(-runProgressRegimeThresholds.maxVisiblePips)
                : subject.items;
            const hiddenCount =
              exceedsMaxPips && overflowMode === 'recent'
                ? subject.items.length - runProgressRegimeThresholds.maxVisiblePips
                : 0;
            const overflowKey = `${subject.id}\0__overflow__`;

            return (
              <li
                key={subject.id}
                data-subject-id={subject.id}
                {...stylex.props(styles.subjectItem, subjectIndex > 0 && styles.subjectItemDivider)}
              >
                <div data-subject-row="" {...stylex.props(styles.subjectRow)}>
                  <div {...stylex.props(styles.subjectIdentity)}>
                    {subject.href !== undefined ? (
                      <a
                        href={subject.href}
                        title={subject.label}
                        onClick={(event) => handleLinkClick(event, subject.onNavigate)}
                        {...stylex.props(styles.subjectLabelLink)}
                      >
                        {subject.label}
                      </a>
                    ) : (
                      <span title={subject.label} {...stylex.props(styles.subjectLabel)}>
                        {subject.label}
                      </span>
                    )}
                    {subject.secondary !== undefined && subject.secondary.length > 0 && (
                      <span title={subject.secondary} {...stylex.props(styles.subjectSecondary)}>
                        {subject.secondary}
                      </span>
                    )}
                  </div>
                  <div {...stylex.props(styles.subjectPipsSlot)}>
                    {useOverflowBar ? (
                      <SubjectOverflowBar
                        subject={subject}
                        locale={locale}
                        hover={hover}
                        onInspect={() => setInspectedKey(overflowKey)}
                        onLeaveInspect={() => setInspectedKey((current) => (current === overflowKey ? null : current))}
                      />
                    ) : (
                      <>
                        <ol
                          aria-label={`${subject.label} items`}
                          data-subject-pips=""
                          {...stylex.props(styles.microPipsList)}
                        >
                          {visibleItems.map((item) => {
                            const key = `${subject.id}\0${item.id}`;
                            const isActive = item.state === 'running' || item.state === 'retrying';
                            const accessibleLabel = subjectItemReadout(subject, item);
                            const hoverContent = itemHoverContent(item, subject);
                            const numericToneStyle =
                              item.numericTone !== undefined && (item.state === 'complete' || item.state === 'neutral')
                                ? numericToneStyles[item.numericTone]
                                : undefined;
                            const visualTick = (
                              <span
                                aria-hidden
                                data-micro-pip-visual=""
                                {...stylex.props(
                                  styles.microPipVisual,
                                  itemStateStyles[item.state],
                                  numericToneStyle,
                                  isActive && styles.activeGlyph,
                                )}
                              />
                            );

                            return (
                              <li
                                key={item.id}
                                data-item-id={item.id}
                                data-item-state={item.state}
                                data-group-gap={item.groupGapBefore === true ? '' : undefined}
                                data-numeric-tone={item.numericTone}
                                {...stylex.props(
                                  styles.microPipWrap,
                                  item.groupGapBefore === true && styles.microPipGroupGap,
                                )}
                              >
                                {item.href !== undefined ? (
                                  <a
                                    href={item.href}
                                    aria-label={accessibleLabel}
                                    onFocus={(event) => {
                                      setInspectedKey(key);
                                      hover.show(event.currentTarget, hoverContent);
                                    }}
                                    onBlur={() => {
                                      setInspectedKey((current) => (current === key ? null : current));
                                      hover.scheduleHide();
                                    }}
                                    onMouseEnter={(event) => {
                                      setInspectedKey(key);
                                      hover.show(event.currentTarget, hoverContent);
                                    }}
                                    onMouseLeave={() => {
                                      setInspectedKey((current) => (current === key ? null : current));
                                      hover.scheduleHide();
                                    }}
                                    onClick={(event) => handleLinkClick(event, item.onNavigate)}
                                    {...stylex.props(styles.microPipHit, styles.microPipLink)}
                                  >
                                    {visualTick}
                                  </a>
                                ) : (
                                  <span
                                    role="img"
                                    tabIndex={0}
                                    aria-label={accessibleLabel}
                                    onFocus={(event) => {
                                      setInspectedKey(key);
                                      hover.show(event.currentTarget, hoverContent);
                                    }}
                                    onBlur={() => {
                                      setInspectedKey((current) => (current === key ? null : current));
                                      hover.scheduleHide();
                                    }}
                                    onMouseEnter={(event) => {
                                      setInspectedKey(key);
                                      hover.show(event.currentTarget, hoverContent);
                                    }}
                                    onMouseLeave={() => {
                                      setInspectedKey((current) => (current === key ? null : current));
                                      hover.scheduleHide();
                                    }}
                                    {...stylex.props(styles.microPipHit)}
                                  >
                                    {visualTick}
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ol>
                        {hiddenCount > 0 && (
                          <span data-subject-overflow-count="" {...stylex.props(styles.subjectOverflowCount)}>
                            +{formatCount(hiddenCount, locale)}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  {hasTrailing && (
                    <div {...stylex.props(styles.subjectTrailing)}>
                      {subject.benchmark !== undefined && (
                        <SubjectBenchmarkTrack benchmark={subject.benchmark} locale={locale} />
                      )}
                      {subject.summary !== undefined && subject.summary.length > 0 && (
                        <span data-subject-summary="" {...stylex.props(styles.subjectSummary)}>
                          {subject.summary}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <p id={laneReadoutId} data-lane-readout="" data-run-progress-readout="" {...stylex.props(accessibility.hidden)}>
          {readoutText}
        </p>
      </>
    );
  } else if (hasCohorts && lane.cohorts !== undefined) {
    bodyNode = (
      <RunProgressCohortsList
        title={lane.title}
        cohorts={lane.cohorts.slice(0, runProgressRegimeThresholds.maxVisibleCohorts)}
        locale={locale}
      />
    );
  } else if (effectiveTotal === 0 && (lane.items === undefined || lane.items.length === 0)) {
    bodyNode = <p {...stylex.props(styles.empty)}>{emptyLabel}</p>;
  } else if (laneRegime === 'tiles' || laneRegime === 'packed') {
    const slots = buildItemSlots(lane.items, effectiveTotal);
    const inspectedItem = inspectedKey !== null ? slots.find((slot) => slot.id === inspectedKey) : undefined;
    const readoutText = inspectedItem !== undefined ? itemReadout(inspectedItem) : '';

    bodyNode =
      laneRegime === 'tiles' ? (
        <RunProgressTilesBody
          title={lane.title}
          slots={slots}
          readoutId={laneReadoutId}
          readoutText={readoutText}
          setInspectedId={setInspectedKey}
          hover={hover}
        />
      ) : (
        <RunProgressPackedBody
          title={lane.title}
          slots={slots}
          readoutId={laneReadoutId}
          readoutText={readoutText}
          setInspectedId={setInspectedKey}
          hover={hover}
        />
      );
  } else {
    const laneItems = lane.items ?? [];
    const aggregate = laneItems.length > 0 ? [aggregateItemsCohort(laneItems, effectiveTotal, lane.title)] : [];

    bodyNode =
      aggregate.length === 0 ? (
        <p {...stylex.props(styles.empty)}>{emptyLabel}</p>
      ) : (
        <RunProgressCohortsList title={lane.title} cohorts={aggregate} locale={locale} />
      );
  }

  return (
    <li key={lane.id} data-lane-id={lane.id} {...stylex.props(styles.laneItem, index > 0 && styles.laneDivider)}>
      <div {...stylex.props(styles.laneHeader)}>
        <div {...stylex.props(styles.laneHeadingGroup)}>
          <p {...stylex.props(styles.laneTitle)}>{lane.title}</p>
          {lane.summary !== undefined && lane.summary.length > 0 && (
            <span data-lane-summary="" {...stylex.props(styles.laneSummary)}>
              {lane.summary}
            </span>
          )}
        </div>
        {lane.href !== undefined && (
          <a
            href={lane.href}
            onClick={(event) => handleLinkClick(event, lane.onNavigate)}
            data-lane-link=""
            {...stylex.props(styles.laneLink)}
          >
            {lane.hrefLabel ?? DEFAULT_LANE_LINK_LABEL}
          </a>
        )}
      </div>
      {bodyNode}
    </li>
  );
}

/**
 * Bounded one-screen run progress map whose representation is selected deterministically from the run's planned size:
 * labeled tiles for up to 12 jobs, a 12-column packed square grid for 13–96 jobs, up to 6 cohort summary strips for
 * 97+ jobs, or hairline-separated horizontal swim lanes when `lanes` are provided. Keeps fixed geometry from `t = 0`
 * with tabular counts and zero live-region noise.
 */
export function RunProgressMap({
  title,
  hideTitle = false,
  locale = DEFAULT_LOCALE,
  plannedTotal,
  items,
  cohorts,
  lanes,
  summary,
  completeSummary,
  emptyLabel = DEFAULT_EMPTY_LABEL,
}: RunProgressMapProps): ReactNode {
  const titleId = useId();
  const readoutId = useId();
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const hover = useFloatingHoverCard();

  if (!hasValidInputs(plannedTotal, summary, cohorts, lanes)) {
    return (
      <section
        aria-labelledby={titleId}
        data-mechane-run-progress-map=""
        data-run-progress-invalid=""
        {...stylex.props(styles.root)}
      >
        <div
          data-run-progress-header=""
          data-run-progress-header-reserved={hideTitle ? '' : undefined}
          {...stylex.props(styles.header, hideTitle && styles.headerHidden)}
        >
          <p
            id={titleId}
            data-mechane-sr-only={hideTitle ? '' : undefined}
            {...stylex.props(styles.title, hideTitle && accessibility.hidden)}
          >
            {title}
          </p>
        </div>
        <p {...stylex.props(styles.invalid)}>{INVALID_COUNTS_LABEL}</p>
      </section>
    );
  }

  const hasLanes = lanes !== undefined && lanes.length > 0;
  const suppliedItems = items ?? [];
  const suppliedCohorts = cohorts ?? [];
  const laneDerivations = hasLanes ? lanes.map(deriveLaneTotals) : [];
  const lanePlannedSum = laneDerivations.reduce((acc, entry) => acc + entry.effectiveTotal, 0);
  const cohortPlannedSum = suppliedCohorts.reduce((acc, cohort) => acc + Math.round(cohort.planned), 0);
  const effectiveTotal = hasLanes
    ? Math.max(Math.round(plannedTotal), lanePlannedSum)
    : Math.max(Math.round(plannedTotal), suppliedItems.length, cohortPlannedSum);
  const regime = resolveRunProgressRegime(effectiveTotal);

  const visibleCohorts: readonly RunProgressCohort[] =
    !hasLanes && regime === 'cohorts'
      ? suppliedCohorts.length > 0
        ? suppliedCohorts.slice(0, runProgressRegimeThresholds.maxVisibleCohorts)
        : suppliedItems.length > 0
          ? [aggregateItemsCohort(suppliedItems, effectiveTotal, title)]
          : []
      : [];

  const totals: RunProgressSummary = hasLanes
    ? summary !== undefined
      ? {
          completed: Math.round(summary.completed),
          errors: Math.round(summary.errors),
          running: Math.round(summary.running),
          queued: Math.round(summary.queued),
        }
      : laneDerivations.reduce<RunProgressSummary>(
          (acc, entry) => ({
            completed: acc.completed + entry.totals.completed,
            errors: acc.errors + entry.totals.errors,
            running: acc.running + entry.totals.running,
            queued: acc.queued + entry.totals.queued,
          }),
          { completed: 0, errors: 0, running: 0, queued: 0 },
        )
    : deriveSummary(summary, suppliedItems, visibleCohorts, effectiveTotal);

  const slots =
    !hasLanes && (regime === 'tiles' || regime === 'packed') ? buildItemSlots(suppliedItems, effectiveTotal) : [];

  const inspectedItem = inspectedId !== null ? slots.find((slot) => slot.id === inspectedId) : undefined;
  const readoutText = inspectedItem !== undefined ? itemReadout(inspectedItem) : '';
  const isEmpty = !hasLanes && effectiveTotal === 0 && suppliedItems.length === 0 && suppliedCohorts.length === 0;
  const isAllComplete =
    !isEmpty &&
    effectiveTotal > 0 &&
    totals.completed >= effectiveTotal &&
    totals.errors === 0 &&
    totals.running === 0 &&
    totals.queued === 0;
  const hasCompleteSummary = completeSummary !== undefined && completeSummary.length > 0;
  const showSummaryList = !isEmpty && (!isAllComplete || hasCompleteSummary);

  return (
    <section
      aria-labelledby={titleId}
      data-mechane-run-progress-map=""
      data-regime={hasLanes ? 'lanes' : regime}
      data-planned-total={effectiveTotal}
      onMouseLeave={hover.containerProps.onMouseLeave}
      {...stylex.props(styles.root)}
    >
      {hasLanes ? (
        <p id={titleId} data-mechane-sr-only="" {...stylex.props(accessibility.hidden)}>
          {title}
        </p>
      ) : (
        <div
          data-run-progress-header=""
          data-run-progress-header-reserved={hideTitle && !showSummaryList ? '' : undefined}
          {...stylex.props(styles.header, hideTitle && styles.headerHidden)}
        >
          <p
            id={titleId}
            data-mechane-sr-only={hideTitle ? '' : undefined}
            {...stylex.props(styles.title, hideTitle && accessibility.hidden)}
          >
            {title}
          </p>
          {showSummaryList && (
            <ul aria-label="Run progress summary" data-run-progress-summary="" {...stylex.props(styles.summaryList)}>
              {isAllComplete ? (
                <li data-run-progress-complete-summary="" {...stylex.props(styles.summarySlot, styles.summaryDone)}>
                  {completeSummary}
                </li>
              ) : (
                <>
                  <li {...stylex.props(styles.summarySlot, styles.summaryDone)}>
                    {formatCount(totals.completed, locale)} / {formatCount(effectiveTotal, locale)} done
                  </li>
                  {totals.running > 0 && (
                    <li {...stylex.props(styles.summarySlot, styles.summaryRunning)}>
                      {formatCount(totals.running, locale)} active
                    </li>
                  )}
                  {totals.errors > 0 && (
                    <li data-run-progress-errors="" {...stylex.props(styles.summarySlot, styles.summaryError)}>
                      {formatCount(totals.errors, locale)} {totals.errors === 1 ? 'error' : 'errors'}
                    </li>
                  )}
                  {totals.queued > 0 && (
                    <li {...stylex.props(styles.summarySlot)}>{formatCount(totals.queued, locale)} queued</li>
                  )}
                </>
              )}
            </ul>
          )}
        </div>
      )}

      {hasLanes ? (
        <ol aria-label={title} data-run-progress-lanes="" {...stylex.props(styles.lanesList)}>
          {lanes.map((lane, index) => (
            <RunProgressLaneView
              key={lane.id}
              lane={lane}
              index={index}
              locale={locale}
              emptyLabel={emptyLabel}
              hover={hover}
            />
          ))}
        </ol>
      ) : isEmpty ? (
        <p {...stylex.props(styles.empty)}>{emptyLabel}</p>
      ) : regime === 'tiles' ? (
        <RunProgressTilesBody
          title={title}
          slots={slots}
          readoutId={readoutId}
          readoutText={readoutText}
          setInspectedId={setInspectedId}
          hover={hover}
        />
      ) : regime === 'packed' ? (
        <RunProgressPackedBody
          title={title}
          slots={slots}
          readoutId={readoutId}
          readoutText={readoutText}
          setInspectedId={setInspectedId}
          hover={hover}
        />
      ) : visibleCohorts.length === 0 ? (
        <p {...stylex.props(styles.empty)}>{emptyLabel}</p>
      ) : (
        <RunProgressCohortsList title={title} cohorts={visibleCohorts} locale={locale} />
      )}
      <FloatingHoverCard {...hover.cardProps} />
    </section>
  );
}
