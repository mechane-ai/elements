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

export interface RunProgressItem {
  readonly id: string;
  readonly label: string;
  readonly secondary?: string | undefined;
  readonly state: RunProgressItemState;
  readonly shortLabel?: string | undefined;
  readonly detail?: string | undefined;
  readonly href?: string | undefined;
  readonly onNavigate?: (() => SyncVoid) | undefined;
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
  readonly summary?: RunProgressSummary | undefined;
  readonly completeSummary?: string | undefined;
  readonly emptyLabel?: string | undefined;
}

export const runProgressRegimeThresholds = { tilesMax: 12, packedMax: 96, maxVisibleCohorts: 6 } as const;

const DEFAULT_LOCALE = 'en-US';
const DEFAULT_EMPTY_LABEL = 'No planned work items.';
const INVALID_COUNTS_LABEL = 'Invalid progress counts.';

const activePulse = stylex.keyframes({ '0%': { opacity: 1 }, '50%': { opacity: 0.45 }, '100%': { opacity: 1 } });

const styles = stylex.create({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacing.sm,
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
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

function itemHoverContent(item: RunProgressItem): FloatingHoverContent {
  const primary = item.tooltipTitle ?? item.label;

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

function hasValidInputs(
  plannedTotal: number,
  summary: RunProgressSummary | undefined,
  cohorts: readonly RunProgressCohort[] | undefined,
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

/**
 * Bounded one-screen run progress map whose representation is selected deterministically from the run's planned size:
 * labeled tiles for up to 12 jobs, a 12-column packed square grid for 13–96 jobs, and up to 6 cohort summary strips
 * for 97+ jobs. Keeps fixed geometry from `t = 0` with tabular counts and zero live-region noise.
 */
export function RunProgressMap({
  title,
  hideTitle = false,
  locale = DEFAULT_LOCALE,
  plannedTotal,
  items,
  cohorts,
  summary,
  completeSummary,
  emptyLabel = DEFAULT_EMPTY_LABEL,
}: RunProgressMapProps): ReactNode {
  const titleId = useId();
  const readoutId = useId();
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const hover = useFloatingHoverCard();

  if (!hasValidInputs(plannedTotal, summary, cohorts)) {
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

  const suppliedItems = items ?? [];
  const suppliedCohorts = cohorts ?? [];
  const cohortPlannedSum = suppliedCohorts.reduce((acc, cohort) => acc + Math.round(cohort.planned), 0);
  const effectiveTotal = Math.max(Math.round(plannedTotal), suppliedItems.length, cohortPlannedSum);
  const regime = resolveRunProgressRegime(effectiveTotal);

  const visibleCohorts: readonly RunProgressCohort[] =
    regime === 'cohorts'
      ? suppliedCohorts.length > 0
        ? suppliedCohorts.slice(0, runProgressRegimeThresholds.maxVisibleCohorts)
        : suppliedItems.length > 0
          ? [aggregateItemsCohort(suppliedItems, effectiveTotal, title)]
          : []
      : [];

  const totals: RunProgressSummary = deriveSummary(summary, suppliedItems, visibleCohorts, effectiveTotal);
  const slots = regime === 'tiles' || regime === 'packed' ? buildItemSlots(suppliedItems, effectiveTotal) : [];

  const inspectedItem = inspectedId !== null ? slots.find((slot) => slot.id === inspectedId) : undefined;
  const readoutText = inspectedItem !== undefined ? itemReadout(inspectedItem) : '';
  const isEmpty = effectiveTotal === 0 && suppliedItems.length === 0 && suppliedCohorts.length === 0;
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
      data-regime={regime}
      data-planned-total={effectiveTotal}
      onMouseLeave={hover.containerProps.onMouseLeave}
      {...stylex.props(styles.root)}
    >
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

      {isEmpty ? (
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
