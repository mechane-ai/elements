import * as stylex from '@stylexjs/stylex';
import { formatNumber } from '@ui-sdk/core/number';
import type { NumberFormat } from '@ui-sdk/core/number';
import type { ReactNode } from 'react';
import { accessibility } from '../../foundations/src/accessibility.ts';
import { chartColors, colors, spacing, typography } from '../../foundations/src/tokens.stylex.ts';

export interface BenchmarkCellProps {
  /** Primary metric value, or null when not recorded. */
  readonly value: number | null;
  /** Observed minimum across the comparison pool. */
  readonly min: number;
  /** Observed maximum across the comparison pool. */
  readonly max: number;
  /** Comparison baseline (for example, the pool average). */
  readonly baseline: number;
  /** Number of entries in the comparison pool. Values below 2 omit the track and delta cleanly. */
  readonly poolSize?: number | undefined;
  /** Optional signed delta string (for example, "+2.6 pp" or "-7.8 pp"). */
  readonly deltaLabel?: string | undefined;
  /** Optional quiet rank string (for example, "#4/7"). */
  readonly rankLabel?: string | undefined;
  /** Locale used to format numeric values. */
  readonly locale: string;
  /** Number format options for the primary value. */
  readonly format?: NumberFormat | undefined;
  /** Optional accessible summary overriding the generated cell description. */
  readonly ariaLabel?: string | undefined;
}

type BenchmarkDirection = 'positive' | 'negative' | 'neutral';

const DEFAULT_FORMAT: NumberFormat = { maximumFractionDigits: 1 };
const MISSING_VALUE_TEXT = 'Unavailable';
const INVALID_VALUE_TEXT = 'Invalid value';
const TRACK_INSET_PERCENT = 6;
const TRACK_SPAN_PERCENT = 100 - TRACK_INSET_PERCENT * 2;

const styles = stylex.create({
  root: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: spacing.xs,
    minWidth: 0,
    maxWidth: '100%',
    height: typography.bodyLineHeight,
    minHeight: typography.bodyLineHeight,
    color: colors.ink,
    fontFamily: typography.monoFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.bodyLineHeight,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
  },
  value: { color: colors.ink, fontWeight: typography.mediumWeight, flexShrink: 0, minWidth: '5ch', textAlign: 'end' },
  track: { position: 'relative', display: 'inline-block', width: 72, height: 14, flexShrink: 0 },
  rail: {
    position: 'absolute',
    insetInlineStart: `${TRACK_INSET_PERCENT}%`,
    insetInlineEnd: `${TRACK_INSET_PERCENT}%`,
    insetBlockStart: '50%',
    height: 1,
    transform: 'translateY(-50%)',
    backgroundColor: colors.line,
  },
  baselineTick: {
    position: 'absolute',
    insetBlockStart: '50%',
    width: 1.5,
    height: 10,
    transform: 'translate(-50%, -50%)',
    backgroundColor: colors.muted,
  },
  dot: {
    position: 'absolute',
    insetBlockStart: '50%',
    width: 6,
    height: 6,
    borderRadius: '50%',
    transform: 'translate(-50%, -50%)',
    boxShadow: `0 0 0 1.5px ${colors.surface}`,
  },
  dotPositive: { backgroundColor: chartColors.positive },
  dotNegative: { backgroundColor: chartColors.negative },
  dotNeutral: { backgroundColor: colors.ink },
  delta: { flexShrink: 0, fontWeight: typography.mediumWeight, minWidth: '7ch', textAlign: 'end' },
  deltaPositive: { color: chartColors.positive },
  deltaNegative: { color: chartColors.negative },
  deltaNeutral: { color: colors.muted },
  rank: { color: colors.muted, fontWeight: typography.regularWeight, flexShrink: 0, minWidth: '4ch', textAlign: 'end' },
  missing: { color: colors.muted, fontFamily: typography.fontFamily },
  invalid: { color: colors.danger, fontFamily: typography.fontFamily },
  leftPct: (pct: string) => ({ insetInlineStart: pct }),
});

function formatNumericValue(value: number, locale: string, format: NumberFormat): string {
  if (!Number.isFinite(value)) {
    return MISSING_VALUE_TEXT;
  }

  return formatNumber(value, locale, format);
}

function clampUnit(ratio: number): number {
  return Math.min(Math.max(ratio, 0), 1);
}

function resolveTrackPercent(value: number, min: number, max: number): number {
  const span = max - min;

  if (!Number.isFinite(span) || span <= 0) {
    return 50;
  }

  return TRACK_INSET_PERCENT + clampUnit((value - min) / span) * TRACK_SPAN_PERCENT;
}

function resolveDirection(value: number, baseline: number, min: number, max: number): BenchmarkDirection {
  if (min === max || value === baseline) {
    return 'neutral';
  }

  return value > baseline ? 'positive' : 'negative';
}

const dotDirectionStyles: Readonly<Record<BenchmarkDirection, stylex.StyleXStyles>> = {
  positive: styles.dotPositive,
  negative: styles.dotNegative,
  neutral: styles.dotNeutral,
};

const deltaDirectionStyles: Readonly<Record<BenchmarkDirection, stylex.StyleXStyles>> = {
  positive: styles.deltaPositive,
  negative: styles.deltaNegative,
  neutral: styles.deltaNeutral,
};

/**
 * Compact, zero-CLS table cell combining a formatted primary value, an inline 72×14px Tufte micro-track spanning the
 * observed `[min, max]` range with a vertical `baseline` tick and value dot, and optional signed delta and quiet rank.
 */
export function BenchmarkCell({
  value,
  min,
  max,
  baseline,
  poolSize,
  deltaLabel,
  rankLabel,
  locale,
  format = DEFAULT_FORMAT,
  ariaLabel,
}: BenchmarkCellProps): ReactNode {
  const hasInvalidPoolSize = poolSize !== undefined && (!Number.isFinite(poolSize) || poolSize < 0);

  if (hasInvalidPoolSize) {
    return (
      <span
        data-mechane-benchmark-cell="invalid"
        title="Pool size must be a finite, non-negative number."
        {...stylex.props(styles.root, styles.invalid)}
      >
        {INVALID_VALUE_TEXT}
      </span>
    );
  }

  if (value === null) {
    return (
      <span data-mechane-benchmark-cell="missing" {...stylex.props(styles.root, styles.missing)}>
        {MISSING_VALUE_TEXT}
      </span>
    );
  }

  const showComparison = poolSize === undefined || poolSize >= 2;
  const hasInvalidNumbers =
    !Number.isFinite(value) ||
    (showComparison && (!Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(baseline) || min > max));

  if (hasInvalidNumbers) {
    return (
      <span
        data-mechane-benchmark-cell="invalid"
        title="Benchmark value, baseline, and bounds must be finite with min <= max."
        {...stylex.props(styles.root, styles.invalid)}
      >
        {INVALID_VALUE_TEXT}
      </span>
    );
  }

  const formattedValue = formatNumericValue(value, locale, format);
  const hasRank = rankLabel !== undefined && rankLabel.length > 0;

  if (!showComparison) {
    const visibleNodes = (
      <>
        <span data-benchmark-value="" {...stylex.props(styles.value)}>
          {formattedValue}
        </span>
        {hasRank && (
          <span data-benchmark-rank="" {...stylex.props(styles.rank)}>
            {rankLabel}
          </span>
        )}
      </>
    );

    return (
      <div data-mechane-benchmark-cell="solo" {...stylex.props(styles.root)}>
        {ariaLabel !== undefined ? (
          <>
            <span aria-hidden {...stylex.props(styles.root)}>
              {visibleNodes}
            </span>
            <span {...stylex.props(accessibility.hidden)}>{ariaLabel}</span>
          </>
        ) : (
          visibleNodes
        )}
      </div>
    );
  }

  const direction = resolveDirection(value, baseline, min, max);
  const baselinePct = resolveTrackPercent(baseline, min, max);
  const valuePct = resolveTrackPercent(value, min, max);
  const hasDelta = deltaLabel !== undefined && deltaLabel.length > 0;
  const baselineText = formatNumericValue(baseline, locale, format);
  const minText = formatNumericValue(min, locale, format);
  const maxText = formatNumericValue(max, locale, format);
  const detailParts = [`Value ${formattedValue}`, `Baseline ${baselineText}`, `Range ${minText} to ${maxText}`];

  if (hasDelta) {
    detailParts.push(deltaLabel);
  }

  if (hasRank) {
    detailParts.push(rankLabel);
  }

  const detailSummary = detailParts.join(' · ');

  const visibleContent = (
    <>
      <span data-benchmark-value="" {...stylex.props(styles.value)}>
        {formattedValue}
      </span>
      <span aria-hidden data-benchmark-track="" {...stylex.props(styles.track)}>
        <span {...stylex.props(styles.rail)} />
        <span data-benchmark-baseline="" {...stylex.props(styles.baselineTick, styles.leftPct(`${baselinePct}%`))} />
        <span
          data-benchmark-dot=""
          data-benchmark-direction={direction}
          {...stylex.props(styles.dot, dotDirectionStyles[direction], styles.leftPct(`${valuePct}%`))}
        />
      </span>
      {hasDelta && (
        <span data-benchmark-delta="" {...stylex.props(styles.delta, deltaDirectionStyles[direction])}>
          {deltaLabel}
        </span>
      )}
      {hasRank && (
        <span data-benchmark-rank="" {...stylex.props(styles.rank)}>
          {rankLabel}
        </span>
      )}
    </>
  );

  return (
    <div data-mechane-benchmark-cell="compared" title={ariaLabel ?? detailSummary} {...stylex.props(styles.root)}>
      {ariaLabel !== undefined ? (
        <>
          <span aria-hidden {...stylex.props(styles.root)}>
            {visibleContent}
          </span>
          <span {...stylex.props(accessibility.hidden)}>{ariaLabel}</span>
        </>
      ) : (
        <>
          {visibleContent}
          <span {...stylex.props(accessibility.hidden)}>
            {`, baseline ${baselineText}, range ${minText} to ${maxText}`}
          </span>
        </>
      )}
    </div>
  );
}
