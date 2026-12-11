import * as stylex from '@stylexjs/stylex';
import { formatNumber } from '@ui-sdk/core/number';
import type { ReactNode } from 'react';
import { accessibility } from '../../foundations/src/accessibility.ts';
import { chartColors, colors, radii, spacing, typography } from '../../foundations/src/tokens.stylex.ts';

export type OutcomeStripState =
  | 'queued'
  | 'running'
  | 'retrying'
  | 'positive'
  | 'negative'
  | 'neutral'
  | 'failed'
  | 'canceled';

export interface OutcomeStripItem {
  readonly id: string;
  readonly state: OutcomeStripState;
  readonly shortLabel?: string | undefined;
  readonly label?: string | undefined;
}

export interface OutcomeStripCounts {
  readonly positive: number;
  readonly neutral?: number | undefined;
  readonly negative: number;
  readonly errors?: number | undefined;
  readonly running?: number | undefined;
  readonly queued?: number | undefined;
  readonly canceled?: number | undefined;
}

export interface OutcomeStripCategoricalProps {
  readonly kind: 'categorical';
  readonly items?: readonly OutcomeStripItem[] | undefined;
  readonly counts?: OutcomeStripCounts | undefined;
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

export const outcomeStripLimits = { maxInlinePips: 8 } as const;

const DEFAULT_DOMAIN: readonly [number, number] = [0, 1];
const DEFAULT_FORMAT: Intl.NumberFormatOptions = { maximumFractionDigits: 1 };
const DEFAULT_LOCALE = 'en-US';
const MISSING_VALUE_TEXT = 'Unavailable';
const INVALID_VALUE_TEXT = 'Invalid value';

const styles = stylex.create({
  root: {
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
  pips: { display: 'inline-flex', alignItems: 'center', gap: spacing.xxs, margin: 0, padding: 0, listStyle: 'none' },
  pip: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxSizing: 'border-box',
    minWidth: 20,
    height: 20,
    paddingInline: spacing.xxs,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.sm,
    fontFamily: typography.monoFamily,
    fontSize: '11px',
    lineHeight: 1,
    fontWeight: typography.mediumWeight,
  },
  pipQueued: {
    backgroundColor: colors.canvas,
    borderColor: colors.line,
    color: colors.faint,
    fontWeight: typography.regularWeight,
  },
  pipRunning: {
    backgroundColor: `color-mix(in srgb, ${chartColors.series1} 12%, ${colors.surface})`,
    borderColor: `color-mix(in srgb, ${chartColors.series1} 42%, ${colors.line})`,
    color: chartColors.series1,
  },
  pipRetrying: {
    backgroundColor: colors.warningSoft,
    borderColor: `color-mix(in srgb, ${colors.warning} 42%, ${colors.line})`,
    color: colors.warning,
  },
  pipPositive: {
    backgroundColor: colors.accentSoft,
    borderColor: `color-mix(in srgb, ${colors.accent} 32%, ${colors.line})`,
    color: colors.accent,
    fontWeight: typography.strongWeight,
  },
  pipNegative: {
    backgroundColor: `color-mix(in srgb, ${colors.danger} 7%, ${colors.surface})`,
    borderColor: `color-mix(in srgb, ${colors.danger} 22%, ${colors.line})`,
    color: `color-mix(in srgb, ${colors.danger} 78%, ${colors.muted})`,
  },
  pipNeutral: { backgroundColor: colors.canvas, borderColor: colors.line, color: colors.muted },
  pipFailed: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.danger,
    color: colors.danger,
    fontWeight: typography.boldWeight,
  },
  pipCanceled: {
    backgroundColor: colors.surface,
    borderStyle: 'dashed',
    borderColor: colors.line,
    color: colors.faint,
    fontWeight: typography.regularWeight,
  },
  summary: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: spacing.xs,
    fontFamily: typography.monoFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.bodyLineHeight,
    fontVariantNumeric: 'tabular-nums',
  },
  sep: { color: colors.faint },
  countPositive: { color: colors.accent, fontWeight: typography.strongWeight },
  countNeutral: { color: colors.muted, fontWeight: typography.mediumWeight },
  countNegative: {
    color: `color-mix(in srgb, ${colors.danger} 80%, ${colors.muted})`,
    fontWeight: typography.mediumWeight,
  },
  countRunning: { color: chartColors.series1, fontWeight: typography.mediumWeight },
  countMuted: { color: colors.muted, fontWeight: typography.regularWeight },
  errorBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    height: 18,
    paddingInline: spacing.xs,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.danger,
    backgroundColor: colors.dangerSoft,
    color: colors.danger,
    fontFamily: typography.monoFamily,
    fontSize: '11px',
    lineHeight: 1,
    fontWeight: typography.strongWeight,
  },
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

const defaultPipGlyph: Readonly<Record<OutcomeStripState, string>> = {
  queued: '○',
  running: '●',
  retrying: '↻',
  positive: 'W',
  negative: 'L',
  neutral: 'D',
  failed: '×',
  canceled: '—',
};

const pipStateLabel: Readonly<Record<OutcomeStripState, string>> = {
  queued: 'Queued',
  running: 'Running',
  retrying: 'Retrying',
  positive: 'Win',
  negative: 'Loss',
  neutral: 'Draw',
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
  failed: styles.pipFailed,
  canceled: styles.pipCanceled,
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

  return { positive, neutral, negative, errors, running, queued, canceled };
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

/**
 * Compact table cell graphic for categorical outcome strips (inline pips for up to 8 items, tabular W·D·L and
 * execution-state summary above 8) and multi-seed numeric distributions (`min ├──●──┤ max` on a shared column domain).
 */
export function OutcomeStripCell(props: OutcomeStripCellProps): ReactNode {
  if (props.kind === 'categorical') {
    const locale = props.locale ?? DEFAULT_LOCALE;
    const items = props.items;

    if (items !== undefined && items.length > 0 && items.length <= outcomeStripLimits.maxInlinePips) {
      const summaryText = items.map((item) => item.label ?? pipStateLabel[item.state]).join(', ');

      return (
        <div data-mechane-outcome-strip="pips" {...stylex.props(styles.root)}>
          <ul aria-hidden {...stylex.props(styles.pips)}>
            {items.map((item) => (
              <li
                key={item.id}
                title={item.label ?? pipStateLabel[item.state]}
                data-pip-state={item.state}
                {...stylex.props(styles.pip, pipStateStyles[item.state])}
              >
                {item.shortLabel ?? defaultPipGlyph[item.state]}
              </li>
            ))}
          </ul>
          <span {...stylex.props(accessibility.hidden)}>{summaryText}</span>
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
    const errors = Math.round(counts.errors ?? 0);
    const running = Math.round(counts.running ?? 0);
    const queued = Math.round(counts.queued ?? 0);
    const canceled = Math.round(counts.canceled ?? 0);

    const hasOutcomes = positive > 0 || neutral > 0 || negative > 0;
    const hasExecutionCounts = running > 0 || queued > 0 || canceled > 0 || errors > 0;
    const showOutcomes = hasOutcomes || !hasExecutionCounts;

    const visualSegments: Array<{ readonly key: string; readonly node: ReactNode }> = [];
    const accessibleParts: string[] = [];

    if (showOutcomes) {
      visualSegments.push({
        key: 'positive',
        node: <span {...stylex.props(styles.countPositive)}>{formatInt(positive, locale)}W</span>,
      });
      accessibleParts.push(pluralize(positive, 'win', 'wins', locale));

      if (neutral > 0) {
        visualSegments.push({
          key: 'neutral',
          node: <span {...stylex.props(styles.countNeutral)}>{formatInt(neutral, locale)}D</span>,
        });
        accessibleParts.push(pluralize(neutral, 'draw', 'draws', locale));
      }

      visualSegments.push({
        key: 'negative',
        node: <span {...stylex.props(styles.countNegative)}>{formatInt(negative, locale)}L</span>,
      });
      accessibleParts.push(pluralize(negative, 'loss', 'losses', locale));
    }

    if (running > 0) {
      visualSegments.push({
        key: 'running',
        node: <span {...stylex.props(styles.countRunning)}>{formatInt(running, locale)}●</span>,
      });
      accessibleParts.push(`${formatInt(running, locale)} running`);
    }

    if (queued > 0) {
      visualSegments.push({
        key: 'queued',
        node: <span {...stylex.props(styles.countMuted)}>{formatInt(queued, locale)}○</span>,
      });
      accessibleParts.push(`${formatInt(queued, locale)} queued`);
    }

    if (canceled > 0) {
      visualSegments.push({
        key: 'canceled',
        node: <span {...stylex.props(styles.countMuted)}>{formatInt(canceled, locale)}—</span>,
      });
      accessibleParts.push(`${formatInt(canceled, locale)} canceled`);
    }

    if (errors > 0) {
      accessibleParts.push(pluralize(errors, 'error', 'errors', locale));
    }

    const accessibleSummary = accessibleParts.join(', ');

    return (
      <div data-mechane-outcome-strip="summary" {...stylex.props(styles.root, styles.summary)}>
        <span aria-hidden {...stylex.props(styles.summary)}>
          {visualSegments.map((segment, index) => (
            <span key={segment.key} {...stylex.props(styles.summary)}>
              {index > 0 && <span {...stylex.props(styles.sep)}>·</span>}
              {segment.node}
            </span>
          ))}
          {errors > 0 && (
            <span
              data-outcome-strip-errors=""
              title={pluralize(errors, 'error', 'errors', locale)}
              {...stylex.props(styles.errorBadge)}
            >
              {formatInt(errors, locale)}×
            </span>
          )}
        </span>
        <span {...stylex.props(accessibility.hidden)}>{accessibleSummary}</span>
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
