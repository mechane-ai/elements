import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { chartColors, colors, radii, spacing, typography } from '../../foundations/src/tokens.stylex.ts';

export type BarMeterTone = 'neutral' | 'positive' | 'warning' | 'negative';

export type BarMeterProps = {
  /** Measured value, or `null` when unavailable (renders fallback text and no bar). */
  readonly value: number | null;
  /** Shared column domain; must include zero (`domain[0] <= 0 && domain[1] >= 0`). */
  readonly domain: readonly [number, number];
  /** Formatted exact value text displayed alongside the bar. */
  readonly formattedValue: string;
  /** Semantic tone for the bar fill. Defaults to `'neutral'`. */
  readonly tone?: BarMeterTone | undefined;
  /** Accessible description for screen readers. */
  readonly ariaLabel?: string | undefined;
};

const styles = stylex.create({
  root: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    width: '100%',
    minWidth: 0,
    fontVariantNumeric: 'tabular-nums',
  },
  track: {
    position: 'relative',
    flex: '1 1 64px',
    minWidth: 48,
    maxWidth: 120,
    height: 6,
    borderRadius: radii.sm,
    backgroundColor: colors.canvas,
    overflow: 'hidden',
  },
  fill: { position: 'absolute', top: 0, bottom: 0, borderRadius: radii.sm },
  fillPosition: (left: string, width: string) => ({ left, width }),
  zeroRule: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: colors.line },
  zeroPosition: (left: string) => ({ left }),
  toneNeutral: { backgroundColor: chartColors.series1 },
  tonePositive: { backgroundColor: colors.accent },
  toneWarning: { backgroundColor: colors.warning },
  toneNegative: { backgroundColor: colors.danger },
  value: {
    flexShrink: 0,
    minWidth: '5.5ch',
    textAlign: 'end',
    color: colors.ink,
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
  },
  missing: { color: colors.muted, fontVariantNumeric: 'tabular-nums' },
});

const toneStyles: Record<BarMeterTone, stylex.StyleXStyles> = {
  neutral: styles.toneNeutral,
  positive: styles.tonePositive,
  warning: styles.toneWarning,
  negative: styles.toneNegative,
};

const PERCENT = 100;

/**
 * Shared low-level inline quantitative bar with trailing tabular value, used by `tableColumns.bar` and
 * `tableColumns.progress` without importing the plotting stack into `collections`.
 */
export function BarMeter({ value, domain, formattedValue, tone = 'neutral', ariaLabel }: BarMeterProps): ReactNode {
  const [min, max] = domain;
  const span = max - min;

  if (min > 0 || max < 0 || !Number.isFinite(min) || !Number.isFinite(max) || span <= 0) {
    throw new RangeError(`BarMeter domain [${min}, ${max}] must be finite, strictly increasing, and include zero.`);
  }

  if (value === null || !Number.isFinite(value)) {
    return (
      <span data-mechane-bar-meter="missing" {...stylex.props(styles.missing)}>
        {formattedValue}
      </span>
    );
  }

  if (value < min || value > max) {
    throw new RangeError(
      `BarMeter value ${value} is outside column domain [${min}, ${max}]. Expand the domain instead of silently clamping.`,
    );
  }

  const zeroPct = ((0 - min) / span) * PERCENT;
  const valuePct = ((value - min) / span) * PERCENT;
  const leftPct = Math.min(zeroPct, valuePct);
  const widthPct = Math.abs(valuePct - zeroPct);

  return (
    <span data-mechane-bar-meter="value" aria-label={ariaLabel} {...stylex.props(styles.root)}>
      <span aria-hidden {...stylex.props(styles.track)}>
        <span {...stylex.props(styles.fill, toneStyles[tone], styles.fillPosition(`${leftPct}%`, `${widthPct}%`))} />
        {min < 0 && max > 0 ? <span {...stylex.props(styles.zeroRule, styles.zeroPosition(`${zeroPct}%`))} /> : null}
      </span>
      <span {...stylex.props(styles.value)}>{formattedValue}</span>
    </span>
  );
}
