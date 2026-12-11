import * as stylex from '@stylexjs/stylex';
import { formatNumber } from '@ui-sdk/core/number';
import { useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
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
import { FloatingHoverCard, useFloatingHoverCard } from './floating-hover-card.tsx';
import type { FloatingHoverContent } from './floating-hover-card.tsx';

export type OutcomeStripState =
  | 'queued'
  | 'running'
  | 'retrying'
  | 'positive'
  | 'negative'
  | 'neutral'
  | 'complete'
  | 'failed'
  | 'canceled';

export type OutcomeStripNumericTone = 'above' | 'average' | 'below';

export type OutcomeStripOverflow = 'bar' | 'recent';

export interface OutcomeStripItem {
  readonly id: string;
  readonly state: OutcomeStripState;
  readonly shortLabel?: string | undefined;
  readonly label?: string | undefined;
  readonly numericTone?: OutcomeStripNumericTone | undefined;
  readonly tooltipTitle?: string | undefined;
  readonly tooltipDetail?: string | undefined;
  readonly href?: string | undefined;
  readonly onNavigate?: (() => SyncVoid) | undefined;
}

export interface OutcomeStripCounts {
  readonly positive: number;
  readonly neutral?: number | undefined;
  readonly negative: number;
  readonly complete?: number | undefined;
  readonly errors?: number | undefined;
  readonly running?: number | undefined;
  readonly queued?: number | undefined;
  readonly canceled?: number | undefined;
}

export interface OutcomeStripCategoricalProps {
  readonly kind: 'categorical';
  readonly items?: readonly OutcomeStripItem[] | undefined;
  readonly counts?: OutcomeStripCounts | undefined;
  readonly overflow?: OutcomeStripOverflow | undefined;
  readonly locale?: string | undefined;
}

export interface OutcomeStripDistributionProps {
  readonly kind: 'distribution';
  readonly min: number | null;
  readonly median: number | null;
  readonly max: number | null;
  readonly count: number;
  readonly domain?: readonly [number, number] | undefined;
  readonly locale: string;
  readonly format?: Intl.NumberFormatOptions | undefined;
}

export type OutcomeStripCellProps = OutcomeStripCategoricalProps | OutcomeStripDistributionProps;

export const outcomeStripLimits = { maxInlinePips: 24 } as const;

const DEFAULT_DOMAIN: readonly [number, number] = [0, 1];
const DEFAULT_FORMAT: Intl.NumberFormatOptions = { maximumFractionDigits: 1 };
const DEFAULT_LOCALE = 'en-US';
const MISSING_VALUE_TEXT = 'Unavailable';
const INVALID_VALUE_TEXT = 'Invalid value';

const activePulse = stylex.keyframes({ '0%': { opacity: 1 }, '50%': { opacity: 0.45 }, '100%': { opacity: 1 } });

const styles = stylex.create({
  root: {
    position: 'relative',
    zIndex: 1,
    display: 'inline-flex',
    alignItems: 'center',
    gap: spacing.xs,
    minWidth: 0,
    maxWidth: '100%',
    color: colors.ink,
    fontFamily: typography.fontFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.bodyLineHeight,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
  },
  barRoot: {
    position: 'relative',
    zIndex: 1,
    display: 'flex',
    alignItems: 'center',
    width: '100%',
    minWidth: 96,
    maxWidth: 288,
  },
  pips: {
    display: 'inline-flex',
    flexWrap: 'nowrap',
    alignItems: 'center',
    gap: 0,
    margin: 0,
    padding: 0,
    listStyle: 'none',
  },
  pipItem: {
    position: 'relative',
    zIndex: { 'default': 0, ':hover': 2 },
    display: 'inline-flex',
    alignItems: 'center',
    flexShrink: 0,
  },
  pipItemActive: { zIndex: 2 },
  pipHit: {
    'position': 'relative',
    'display': 'inline-flex',
    'alignItems': 'center',
    'justifyContent': 'flex-start',
    'boxSizing': 'border-box',
    'width': 10,
    'height': 24,
    'paddingBlock': 4,
    'paddingInlineStart': 0,
    'paddingInlineEnd': 1,
    'textDecoration': 'none',
    'outlineStyle': 'none',
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: 0,
      borderRadius: 0,
    },
  },
  pipHitLast: { width: 9, paddingInlineEnd: 0 },
  pipHitLink: { cursor: 'pointer' },
  pipVisual: {
    'position': 'relative',
    'display': 'block',
    'boxSizing': 'border-box',
    'width': 9,
    'height': 16,
    'borderWidth': 0,
    'borderRadius': 0,
    'backgroundColor': colors.canvas,
    'transitionProperty': 'box-shadow, transform',
    'transitionDuration': { default: motion.duration, [conditions.reducedMotion]: '0ms' },
    'transitionTimingFunction': motion.easing,
    ':hover': { boxShadow: `0 0 0 1px ${colors.ink}` },
  },
  pipVisualHovered: {
    zIndex: 2,
    boxShadow: `0 0 0 1px ${colors.ink}`,
    transform: { default: 'scaleY(1.125)', [conditions.reducedMotion]: 'none' },
  },
  pipQueued: { backgroundColor: colors.canvas, boxShadow: `inset 0 0 0 1px ${colors.line}` },
  pipRunning: { backgroundColor: `color-mix(in srgb, ${chartColors.series1} 34%, ${colors.surface})` },
  pipRetrying: {
    backgroundColor: colors.warningSoft,
    boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${colors.warning} 52%, ${colors.line})`,
  },
  pipPositive: { backgroundColor: `color-mix(in srgb, ${colors.accent} 26%, ${colors.surface})` },
  pipNegative: { backgroundColor: `color-mix(in srgb, ${colors.danger} 20%, ${colors.surface})` },
  pipNeutral: { backgroundColor: colors.canvas, boxShadow: `inset 0 0 0 1px ${colors.line}` },
  pipComplete: { backgroundColor: `color-mix(in srgb, ${chartColors.series1} 24%, ${colors.surface})` },
  pipFailed: {
    backgroundColor: `color-mix(in srgb, ${colors.danger} 78%, ${colors.surface})`,
    boxShadow: `inset 0 0 0 1px ${colors.danger}`,
  },
  pipCanceled: { backgroundColor: colors.surface, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.line },
  pipNumericAbove: { backgroundColor: `color-mix(in srgb, ${chartColors.positive} 36%, ${colors.surface})` },
  pipNumericAverage: { backgroundColor: colors.canvas, boxShadow: `inset 0 0 0 1px ${colors.line}` },
  pipNumericBelow: { backgroundColor: `color-mix(in srgb, ${chartColors.negative} 32%, ${colors.surface})` },
  pipActive: {
    animationName: { default: activePulse, [conditions.reducedMotion]: 'none' },
    animationDuration: '1800ms',
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: 'infinite',
  },
  overflowCount: {
    color: colors.muted,
    fontFamily: typography.monoFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  },
  barTrack: {
    'display': 'flex',
    'alignItems': 'stretch',
    'width': '100%',
    'minWidth': 0,
    'height': 10,
    'borderRadius': 0,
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
  barSegment: {
    height: '100%',
    flexBasis: 0,
    flexShrink: 1,
    minWidth: 0,
    transitionProperty: 'flex-grow',
    transitionDuration: { default: motion.duration, [conditions.reducedMotion]: '0ms' },
    transitionTimingFunction: motion.easing,
  },
  barWeight: (flexGrow: number) => ({ flexGrow }),
  barPositive: { backgroundColor: colors.accent },
  barNeutral: { backgroundColor: colors.faint },
  barNegative: { backgroundColor: `color-mix(in srgb, ${colors.danger} 55%, ${colors.muted})` },
  barComplete: { backgroundColor: chartColors.series1 },
  barRunning: { backgroundColor: `color-mix(in srgb, ${chartColors.series1} 45%, ${colors.surface})` },
  barQueuedSpacer: { backgroundColor: 'transparent' },
  barError: { height: '100%', flexBasis: 'auto', flexShrink: 0, minWidth: 4, backgroundColor: colors.danger },
  missing: { color: colors.muted },
  invalid: { color: colors.danger },
  distribution: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: spacing.xs,
    minWidth: 0,
    fontFamily: typography.monoFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.bodyLineHeight,
    fontVariantNumeric: 'tabular-nums',
  },
  endpoint: { color: colors.muted, flexShrink: 0 },
  endpointStrong: { color: colors.ink, fontWeight: typography.mediumWeight },
  track: { position: 'relative', width: 64, height: 16, flexShrink: 0, display: 'inline-block' },
  baseline: {
    position: 'absolute',
    insetInlineStart: 0,
    insetInlineEnd: 0,
    insetBlockStart: '50%',
    height: 1,
    transform: 'translateY(-50%)',
    backgroundColor: colors.line,
  },
  spanBar: {
    position: 'absolute',
    insetBlockStart: '50%',
    height: 2,
    transform: 'translateY(-50%)',
    backgroundColor: `color-mix(in srgb, ${chartColors.series1} 72%, ${colors.ink})`,
    borderRadius: radii.sm,
  },
  whisker: {
    position: 'absolute',
    insetBlockStart: '50%',
    width: 1.5,
    height: 8,
    transform: 'translate(-50%, -50%)',
    backgroundColor: `color-mix(in srgb, ${chartColors.series1} 72%, ${colors.ink})`,
  },
  medianDot: {
    position: 'absolute',
    insetBlockStart: '50%',
    width: 6,
    height: 6,
    borderRadius: '50%',
    transform: 'translate(-50%, -50%)',
    backgroundColor: chartColors.series1,
    boxShadow: `0 0 0 1.5px ${colors.surface}`,
  },
  leftPct: (pct: string) => ({ insetInlineStart: pct }),
  spanRange: (startPct: string, widthPct: string) => ({ insetInlineStart: startPct, width: widthPct }),
});

const pipStateLabel: Readonly<Record<OutcomeStripState, string>> = {
  queued: 'Queued',
  running: 'Running',
  retrying: 'Retrying',
  positive: 'Win',
  negative: 'Loss',
  neutral: 'Draw',
  complete: 'Complete',
  failed: 'Failed',
  canceled: 'Canceled',
};

const pipStateStyles: Readonly<Record<OutcomeStripState, stylex.StyleXStyles>> = {
  queued: styles.pipQueued,
  running: styles.pipRunning,
  retrying: styles.pipRetrying,
  positive: styles.pipPositive,
  negative: styles.pipNegative,
  neutral: styles.pipNeutral,
  complete: styles.pipComplete,
  failed: styles.pipFailed,
  canceled: styles.pipCanceled,
};

const numericToneStyles: Readonly<Record<OutcomeStripNumericTone, stylex.StyleXStyles>> = {
  above: styles.pipNumericAbove,
  average: styles.pipNumericAverage,
  below: styles.pipNumericBelow,
};

function formatNumericValue(value: number, locale: string, format: Intl.NumberFormatOptions): string {
  if (!Number.isFinite(value)) {
    return MISSING_VALUE_TEXT;
  }

  return formatNumber(value, locale, format);
}

function isValidCount(value: number | undefined): boolean {
  return value === undefined || (Number.isFinite(value) && value >= 0);
}

function areCountsValid(counts: OutcomeStripCounts): boolean {
  return (
    isValidCount(counts.positive) &&
    isValidCount(counts.neutral) &&
    isValidCount(counts.negative) &&
    isValidCount(counts.complete) &&
    isValidCount(counts.errors) &&
    isValidCount(counts.running) &&
    isValidCount(counts.queued) &&
    isValidCount(counts.canceled)
  );
}

function tallyItems(items: readonly OutcomeStripItem[]): OutcomeStripCounts {
  let positive = 0;
  let neutral = 0;
  let negative = 0;
  let complete = 0;
  let errors = 0;
  let running = 0;
  let queued = 0;
  let canceled = 0;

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
        queued += 1;
        break;
      case 'canceled':
        canceled += 1;
        break;
    }
  }

  return { positive, neutral, negative, complete, errors, running, queued, canceled };
}

function clampToDomainPercent(value: number, domain: readonly [number, number]): number {
  const [min, max] = domain;
  const span = max - min;

  if (!Number.isFinite(span) || span <= 0 || !Number.isFinite(value)) {
    return 0;
  }

  return Math.min(Math.max((value - min) / span, 0), 1) * 100;
}

function formatInt(value: number, locale: string): string {
  return new Intl.NumberFormat(locale).format(Math.max(0, Math.round(value)));
}

function pluralize(count: number, singular: string, plural: string, locale: string): string {
  const rounded = Math.round(count);

  return `${formatInt(rounded, locale)} ${rounded === 1 ? singular : plural}`;
}

function buildItemHoverContent(item: OutcomeStripItem): FloatingHoverContent {
  const stateText = pipStateLabel[item.state];

  if (item.tooltipTitle !== undefined) {
    return {
      primary: item.tooltipTitle,
      secondary: item.tooltipDetail ?? (item.label !== undefined ? `${stateText} · ${item.label}` : stateText),
    };
  }

  const primary = item.label ?? stateText;
  const secondary = item.tooltipDetail ?? (item.label !== undefined ? stateText : undefined);

  return { primary, ...(secondary !== undefined && { secondary }) };
}

function forwardClickToRowAction(event: MouseEvent<HTMLElement>): void {
  if (event.defaultPrevented) {
    return;
  }

  const trigger = event.currentTarget.closest('tr')?.querySelector<HTMLElement>('[data-row-action]');

  trigger?.click();
}

function handlePipAnchorClick(event: MouseEvent<HTMLAnchorElement>, onNavigate?: () => SyncVoid): void {
  event.stopPropagation();

  if (onNavigate === undefined || !isCurrentPageClick(event)) {
    return;
  }

  event.preventDefault();
  onNavigate();
}

/**
 * Canonical compact table cell graphic for categorical outcome strips (up to 24 continuous gap-bridging micro-ticks
 * with built-in continuous floating hover cards, diverging numeric tones, and proportional stacked bar or recent `+K`
 * overflow above 24) and multi-seed numeric distributions (`min ├──●──┤ max` on a shared column domain).
 */
export function OutcomeStripCell(props: OutcomeStripCellProps): ReactNode {
  const hover = useFloatingHoverCard();
  const [activePipId, setActivePipId] = useState<string | null>(null);

  if (props.kind === 'categorical') {
    const locale = props.locale ?? DEFAULT_LOCALE;
    const items = props.items;
    const overflow: OutcomeStripOverflow = props.overflow ?? 'bar';

    if (
      items !== undefined &&
      items.length > 0 &&
      (items.length <= outcomeStripLimits.maxInlinePips || overflow === 'recent')
    ) {
      const visibleItems =
        items.length > outcomeStripLimits.maxInlinePips ? items.slice(-outcomeStripLimits.maxInlinePips) : items;
      const hiddenCount =
        items.length > outcomeStripLimits.maxInlinePips ? items.length - outcomeStripLimits.maxInlinePips : 0;
      const summaryText = visibleItems.map((item) => item.label ?? pipStateLabel[item.state]).join(', ');
      const accessibleSummary =
        hiddenCount > 0 ? `${summaryText} (+${formatInt(hiddenCount, locale)} more)` : summaryText;

      return (
        <div
          data-outcome-strip=""
          data-mechane-outcome-strip="pips"
          onMouseLeave={() => {
            setActivePipId(null);
            hover.containerProps.onMouseLeave();
          }}
          {...stylex.props(styles.root)}
        >
          <ul aria-label={accessibleSummary} {...stylex.props(styles.pips)}>
            {visibleItems.map((item, itemIndex) => {
              const isLast = itemIndex === visibleItems.length - 1;
              const isHovered = activePipId === item.id;
              const hoverContent = buildItemHoverContent(item);
              const isActive = item.state === 'running' || item.state === 'retrying';
              const numericToneStyle =
                item.numericTone !== undefined && (item.state === 'complete' || item.state === 'neutral')
                  ? numericToneStyles[item.numericTone]
                  : undefined;
              const accessibleLabel =
                hoverContent.secondary !== undefined
                  ? `${hoverContent.primary} · ${hoverContent.secondary}`
                  : hoverContent.primary;
              const visualTick = (
                <span
                  aria-hidden
                  data-outcome-pip-visual=""
                  {...stylex.props(
                    styles.pipVisual,
                    pipStateStyles[item.state],
                    numericToneStyle,
                    isActive && styles.pipActive,
                    isHovered && styles.pipVisualHovered,
                  )}
                />
              );

              return (
                <li
                  key={item.id}
                  data-item-id={item.id}
                  data-pip-state={item.state}
                  data-numeric-tone={item.numericTone}
                  {...stylex.props(styles.pipItem, isHovered && styles.pipItemActive)}
                >
                  {item.href !== undefined ? (
                    <a
                      href={item.href}
                      aria-label={accessibleLabel}
                      onMouseEnter={(event) => {
                        setActivePipId(item.id);
                        hover.show(event.currentTarget, hoverContent);
                      }}
                      onMouseLeave={() => {
                        setActivePipId((current) => (current === item.id ? null : current));
                        hover.scheduleHide();
                      }}
                      onFocus={(event) => {
                        setActivePipId(item.id);
                        hover.show(event.currentTarget, hoverContent);
                      }}
                      onBlur={() => {
                        setActivePipId((current) => (current === item.id ? null : current));
                        hover.scheduleHide();
                      }}
                      onClick={(event) => handlePipAnchorClick(event, item.onNavigate)}
                      {...stylex.props(styles.pipHit, isLast && styles.pipHitLast, styles.pipHitLink)}
                    >
                      {visualTick}
                    </a>
                  ) : (
                    <span
                      role="img"
                      tabIndex={0}
                      aria-label={accessibleLabel}
                      onMouseEnter={(event) => {
                        setActivePipId(item.id);
                        hover.show(event.currentTarget, hoverContent);
                      }}
                      onMouseLeave={() => {
                        setActivePipId((current) => (current === item.id ? null : current));
                        hover.scheduleHide();
                      }}
                      onFocus={(event) => {
                        setActivePipId(item.id);
                        hover.show(event.currentTarget, hoverContent);
                      }}
                      onBlur={() => {
                        setActivePipId((current) => (current === item.id ? null : current));
                        hover.scheduleHide();
                      }}
                      onClick={forwardClickToRowAction}
                      {...stylex.props(styles.pipHit, isLast && styles.pipHitLast)}
                    >
                      {visualTick}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {hiddenCount > 0 && (
            <span data-outcome-strip-overflow-count="" {...stylex.props(styles.overflowCount)}>
              +{formatInt(hiddenCount, locale)}
            </span>
          )}
          <span {...stylex.props(accessibility.hidden)}>{accessibleSummary}</span>
          <FloatingHoverCard {...hover.cardProps} />
        </div>
      );
    }

    const counts = props.counts ?? (items !== undefined && items.length > 0 ? tallyItems(items) : undefined);

    if (counts === undefined) {
      return (
        <span data-mechane-outcome-strip="empty" {...stylex.props(styles.root, styles.missing)}>
          {MISSING_VALUE_TEXT}
        </span>
      );
    }

    if (!areCountsValid(counts)) {
      return (
        <span
          data-mechane-outcome-strip="invalid"
          title="Outcome counts must be finite, non-negative numbers."
          {...stylex.props(styles.root, styles.invalid)}
        >
          {INVALID_VALUE_TEXT}
        </span>
      );
    }

    const positive = Math.round(counts.positive);
    const neutral = Math.round(counts.neutral ?? 0);
    const negative = Math.round(counts.negative);
    const complete = Math.round(counts.complete ?? 0);
    const errors = Math.round(counts.errors ?? 0);
    const running = Math.round(counts.running ?? 0);
    const queued = Math.round(counts.queued ?? 0);
    const canceled = Math.round(counts.canceled ?? 0);
    const inactive = queued + canceled;

    const hasOutcomes = positive > 0 || neutral > 0 || negative > 0;
    const hasExecutionCounts = complete > 0 || running > 0 || queued > 0 || canceled > 0 || errors > 0;
    const showOutcomes = hasOutcomes || !hasExecutionCounts;

    const compactParts: string[] = [];
    const accessibleParts: string[] = [];

    if (showOutcomes) {
      compactParts.push(`${formatInt(positive, locale)}W`);
      accessibleParts.push(pluralize(positive, 'win', 'wins', locale));

      if (neutral > 0) {
        compactParts.push(`${formatInt(neutral, locale)}D`);
        accessibleParts.push(pluralize(neutral, 'draw', 'draws', locale));
      }

      compactParts.push(`${formatInt(negative, locale)}L`);
      accessibleParts.push(pluralize(negative, 'loss', 'losses', locale));
    }

    if (complete > 0) {
      compactParts.push(`${formatInt(complete, locale)} complete`);
      accessibleParts.push(`${formatInt(complete, locale)} complete`);
    }

    if (running > 0) {
      compactParts.push(`${formatInt(running, locale)} active`);
      accessibleParts.push(`${formatInt(running, locale)} running`);
    }

    if (queued > 0) {
      compactParts.push(`${formatInt(queued, locale)} queued`);
      accessibleParts.push(`${formatInt(queued, locale)} queued`);
    }

    if (canceled > 0) {
      compactParts.push(`${formatInt(canceled, locale)} canceled`);
      accessibleParts.push(`${formatInt(canceled, locale)} canceled`);
    }

    if (errors > 0) {
      const errorLabel = pluralize(errors, 'error', 'errors', locale);
      compactParts.push(errorLabel);
      accessibleParts.push(errorLabel);
    }

    const compactSummary = compactParts.join(' · ');
    const accessibleSummary = accessibleParts.join(', ');
    const barHoverContent: FloatingHoverContent = { primary: compactSummary, secondary: accessibleSummary };

    return (
      <div
        data-outcome-strip=""
        data-mechane-outcome-strip="bar"
        onMouseLeave={hover.containerProps.onMouseLeave}
        {...stylex.props(styles.barRoot)}
      >
        <div
          role="img"
          tabIndex={0}
          aria-label={accessibleSummary}
          data-outcome-strip-bar=""
          onMouseEnter={(event) => hover.show(event.currentTarget, barHoverContent)}
          onMouseLeave={hover.scheduleHide}
          onFocus={(event) => hover.show(event.currentTarget, barHoverContent)}
          onBlur={hover.scheduleHide}
          onClick={forwardClickToRowAction}
          {...stylex.props(styles.barTrack)}
        >
          {positive > 0 && (
            <span {...stylex.props(styles.barSegment, styles.barPositive, styles.barWeight(positive))} />
          )}
          {neutral > 0 && <span {...stylex.props(styles.barSegment, styles.barNeutral, styles.barWeight(neutral))} />}
          {negative > 0 && (
            <span {...stylex.props(styles.barSegment, styles.barNegative, styles.barWeight(negative))} />
          )}
          {complete > 0 && (
            <span {...stylex.props(styles.barSegment, styles.barComplete, styles.barWeight(complete))} />
          )}
          {errors > 0 && (
            <span data-outcome-strip-error-segment="" {...stylex.props(styles.barError, styles.barWeight(errors))} />
          )}
          {running > 0 && <span {...stylex.props(styles.barSegment, styles.barRunning, styles.barWeight(running))} />}
          {inactive > 0 && (
            <span {...stylex.props(styles.barSegment, styles.barQueuedSpacer, styles.barWeight(inactive))} />
          )}
        </div>
        <span {...stylex.props(accessibility.hidden)}>{accessibleSummary}</span>
        <FloatingHoverCard {...hover.cardProps} />
      </div>
    );
  }

  const domain = props.domain ?? DEFAULT_DOMAIN;
  const format = props.format ?? DEFAULT_FORMAT;
  const hasValidDomain = Number.isFinite(domain[0]) && Number.isFinite(domain[1]) && domain[0] < domain[1];
  const hasValidCount = Number.isFinite(props.count) && props.count >= 0;
  const hasInvalidNumber =
    !hasValidDomain ||
    !hasValidCount ||
    (props.min !== null && !Number.isFinite(props.min)) ||
    (props.max !== null && !Number.isFinite(props.max)) ||
    (props.median !== null && !Number.isFinite(props.median)) ||
    (props.min !== null && props.max !== null && props.min > props.max);

  if (hasInvalidNumber) {
    return (
      <span
        data-mechane-outcome-strip="invalid"
        title="Distribution values and domain must be finite and ordered."
        {...stylex.props(styles.root, styles.invalid)}
      >
        {INVALID_VALUE_TEXT}
      </span>
    );
  }

  if (props.count === 0 || props.min === null || props.max === null) {
    return (
      <span data-mechane-outcome-strip="missing" {...stylex.props(styles.root, styles.missing)}>
        {MISSING_VALUE_TEXT}
      </span>
    );
  }

  const minText = formatNumericValue(props.min, props.locale, format);
  const maxText = formatNumericValue(props.max, props.locale, format);
  const hasMedian = props.median !== null;
  const medianText = hasMedian ? formatNumericValue(props.median, props.locale, format) : undefined;

  const minPct = clampToDomainPercent(props.min, domain);
  const maxPct = clampToDomainPercent(props.max, domain);
  const medianPct = hasMedian && props.median !== null ? clampToDomainPercent(props.median, domain) : undefined;
  const spanPct = Math.max(maxPct - minPct, 0);

  const tooltipParts = [`Min ${minText}`];

  if (medianText !== undefined) {
    tooltipParts.push(`Median ${medianText}`);
  }

  tooltipParts.push(`Max ${maxText}`, `n=${formatInt(props.count, props.locale)}`);
  const detailSummary = tooltipParts.join(' · ');

  return (
    <div
      data-mechane-outcome-strip="distribution"
      title={detailSummary}
      {...stylex.props(styles.root, styles.distribution)}
    >
      <span {...stylex.props(styles.endpoint)}>{minText}</span>
      <span aria-hidden data-distribution-track="" {...stylex.props(styles.track)}>
        <span {...stylex.props(styles.baseline)} />
        {spanPct > 0 && (
          <span
            data-distribution-span=""
            {...stylex.props(styles.spanBar, styles.spanRange(`${minPct}%`, `${spanPct}%`))}
          />
        )}
        <span {...stylex.props(styles.whisker, styles.leftPct(`${minPct}%`))} />
        <span {...stylex.props(styles.whisker, styles.leftPct(`${maxPct}%`))} />
        {medianPct !== undefined && (
          <span data-distribution-median="" {...stylex.props(styles.medianDot, styles.leftPct(`${medianPct}%`))} />
        )}
      </span>
      <span {...stylex.props(styles.endpoint, styles.endpointStrong)}>{maxText}</span>
      <span {...stylex.props(accessibility.hidden)}>{`, ${detailSummary}`}</span>
    </div>
  );
}
