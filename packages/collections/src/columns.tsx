import * as stylex from '@stylexjs/stylex';
import type { NumberFormat } from '@ui-sdk/core/number';
import type { ReactNode } from 'react';
import { BenchmarkCell } from '../../core/src/benchmark-cell.tsx';
import { Badge, BarMeter, CopyValue, Identifier, Status, TextLink } from '../../core/src/index.ts';
import type { BarMeterTone } from '../../core/src/index.ts';
import { OutcomeStripCell } from '../../core/src/outcome-strip-cell.tsx';
import type { OutcomeStripCellProps } from '../../core/src/outcome-strip-cell.tsx';
import { resolveValue } from '../../foundations/src/page-types.ts';
import type { Value } from '../../foundations/src/page-types.ts';
import { spacing } from '../../foundations/src/tokens.stylex.ts';
import {
  formatCurrencyValue,
  formatDurationValue,
  formatPercentValue,
  formatRatioValue,
  formatTimestampParts,
  microUsdToUsd,
} from './column-formatters.ts';
import { DEFAULT_METRIC_MIN_WIDTH } from './data-table-geometry.ts';
import { createInternalTableColumn } from './data-table-layout.tsx';
import type { DataTableColumn, DataTableColumnRole, InternalTableColumn } from './data-table-layout.tsx';
import { DataTableText } from './data-table-text.tsx';
import type { TableSortValue } from './table-sort.ts';
import { Timestamp } from './timestamp.tsx';

const styles = stylex.create({
  copyRow: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs, maxWidth: '100%', minWidth: 0 },
  copyText: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  linkWrap: {
    display: 'block',
    minWidth: 0,
    maxWidth: '100%',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  endAlignedCell: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', width: '100%', minWidth: 0 },
});

type StatusTone = 'neutral' | 'positive' | 'warning' | 'negative';
type BadgeTone = StatusTone;

const PERCENT_SCALE = 100;

type BaseColumnSpec<CanSort extends boolean = false> = {
  readonly id: string;
  readonly label: string;
  readonly width?: number | undefined;
  readonly isSecondary?: boolean | undefined;
  readonly shouldTruncate?: boolean | undefined;
  readonly canSort?: CanSort | undefined;
};

type PrimaryColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly text: (row: Row) => string;
  readonly secondary?: ((row: Row) => string | null | undefined) | undefined;
};

type TextColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly text: (row: Row) => string | null | undefined;
  readonly secondary?: ((row: Row) => string | null | undefined) | undefined;
  readonly fallback?: string | undefined;
};

type StatusColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly value: (row: Row) => string | null | undefined;
  readonly tone: (row: Row) => StatusTone;
  /** `status` (default) renders a semantic `<Status>` dot; `badge` renders a `<Badge>` pill. */
  readonly variant?: 'status' | 'badge' | undefined;
  readonly fallback?: string | undefined;
};

type BadgeColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly value: (row: Row) => string | null | undefined;
  readonly tone?: ((row: Row) => BadgeTone) | undefined;
  readonly fallback?: string | undefined;
};

type IdentifierColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly value: (row: Row) => string | null | undefined;
  readonly display?: ((value: string) => string) | undefined;
  readonly fallback?: string | undefined;
};

type CopyIdColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly value: (row: Row) => string | null | undefined;
  readonly display?: ((value: string) => string) | undefined;
  readonly copyLabel?: ((row: Row) => string) | undefined;
  readonly fallback?: string | undefined;
};

type NumberColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly value: (row: Row) => number | null | undefined;
  readonly format?: Intl.NumberFormatOptions | ((value: number, row: Row) => string) | undefined;
  readonly secondary?: ((row: Row) => string | null | undefined) | undefined;
  readonly fallback?: string | undefined;
  readonly locale?: string | undefined;
};

type MetricColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  /** Pre-formatted quantitative value (e.g. `"18 / 18"`, `"62.5% (±11%)"`, `"42ms"`). */
  readonly value: (row: Row) => string | null | undefined;
  readonly sortValue?: ((row: Row) => TableSortValue) | undefined;
  readonly secondary?: ((row: Row) => string | null | undefined) | undefined;
  readonly fallback?: string | undefined;
  /** Minimum width hint in CSS pixels for fixed/virtualized tables (defaults to 128px). */
  readonly minWidth?: number | undefined;
};

type PercentColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly value: (row: Row) => number | null | undefined;
  /**
   * Input scale: `'0-1'` (default, unit scale: `0.425` -> `"42.5%"`) or `'0-100'` (`42.5` -> `"42.5%"`). Values with
   * `|value| > 1` on default `'0-1'` scale throw a `RangeError` outside production unless `allowOver100: true`.
   */
  readonly scale?: '0-1' | '0-100' | undefined;
  /** Allows genuine >100% unit-scale ratios (e.g. `1.5` -> `"150.0%"`) when `scale` is `'0-1'`. */
  readonly allowOver100?: boolean | undefined;
  readonly decimals?: number | undefined;
  readonly secondary?: ((row: Row) => string | null | undefined) | undefined;
  readonly fallback?: string | undefined;
  readonly minWidth?: number | undefined;
};

type RatioColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly numerator: (row: Row) => number | null | undefined;
  readonly denominator: (row: Row) => number | null | undefined;
  readonly secondary?: ((row: Row) => string | null | undefined) | undefined;
  readonly fallback?: string | undefined;
  readonly minWidth?: number | undefined;
};

type DurationColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly ms: (row: Row) => number | null | undefined;
  readonly secondary?: ((row: Row) => string | null | undefined) | undefined;
  readonly fallback?: string | undefined;
  readonly minWidth?: number | undefined;
};

type CurrencyColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> &
  (
    | { readonly usd: (row: Row) => number | null | undefined; readonly microUsd?: never }
    | { readonly microUsd: (row: Row) => number | null | undefined; readonly usd?: never }
  ) & {
    readonly decimals?: number | undefined;
    readonly locale?: string | undefined;
    readonly secondary?: ((row: Row) => string | null | undefined) | undefined;
    readonly fallback?: string | undefined;
    readonly minWidth?: number | undefined;
  };

type TimestampColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly ms: (row: Row) => number | null | undefined;
  readonly format?: 'short' | 'relative' | ((ms: number) => string) | undefined;
  readonly tooltip?: boolean | ((ms: number) => string) | undefined;
  readonly fallback?: string | undefined;
  readonly locale?: string | undefined;
  /** Reference epoch in ms for relative formatting. Falls back to `Date.now()` when omitted. */
  readonly nowMs?: number | undefined;
};

export type LinkColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly text: (row: Row) => string | null | undefined;
  readonly href: (row: Row) => string | null | undefined;
  readonly isExternal?: boolean | ((row: Row) => boolean) | undefined;
  readonly role?: 'primary' | 'text' | undefined;
  readonly onNavigate?: ((row: Row, href: string) => void) | undefined;
  readonly missingHref?: 'dash' | 'text' | undefined;
};

type BarColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly value: (row: Row) => number | null | undefined;
  /** Shared column domain; must include zero (`domain[0] <= 0 && domain[1] >= 0`). */
  readonly domain: readonly [number, number];
  readonly format?: Intl.NumberFormatOptions | ((value: number, row: Row) => string) | undefined;
  readonly tone?: ((row: Row) => BarMeterTone) | undefined;
  readonly locale?: string | undefined;
  readonly fallback?: string | undefined;
  readonly minWidth?: number | undefined;
};

type ProgressColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly completed: (row: Row) => number | null | undefined;
  readonly total: (row: Row) => number | null | undefined;
  readonly fallback?: string | undefined;
  readonly minWidth?: number | undefined;
};

export type BenchmarkColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly value: (row: Row) => number | null | undefined;
  readonly min: Value<Row, number>;
  readonly max: Value<Row, number>;
  readonly baseline: Value<Row, number>;
  readonly poolSize?: Value<Row, number | undefined> | undefined;
  readonly deltaLabel?: ((row: Row) => string | null | undefined) | undefined;
  readonly rankLabel?: ((row: Row) => string | null | undefined) | undefined;
  readonly ariaLabel?: ((row: Row) => string | undefined) | undefined;
  readonly locale?: string | undefined;
  readonly format?: NumberFormat | undefined;
  readonly sortValue?: ((row: Row) => TableSortValue) | undefined;
  readonly minWidth?: number | undefined;
};

export type OutcomeStripColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly strip: (row: Row) => OutcomeStripCellProps;
  readonly sortValue?: ((row: Row) => TableSortValue) | undefined;
  readonly minWidth?: number | undefined;
};

type UnsafeCellColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly role?: DataTableColumnRole | undefined;
  /** Required explanation for why a standard `tableColumns.*` factory does not fit. */
  readonly reason: string;
  readonly sortValue?: ((row: Row) => TableSortValue) | undefined;
  readonly cell: (row: Row) => ReactNode;
};

type BrandedColumn<Row, CanSort extends boolean> = DataTableColumn<Row> & { readonly canSort?: CanSort };

function baseColumnProps<CanSort extends boolean = false>(
  spec: BaseColumnSpec<CanSort>,
): Pick<InternalTableColumn<never>, 'width' | 'isSecondary' | 'shouldTruncate'> & { readonly canSort?: CanSort } {
  return {
    ...(spec.width !== undefined && { width: spec.width }),
    ...(spec.isSecondary !== undefined && { isSecondary: spec.isSecondary }),
    ...(spec.shouldTruncate !== undefined && { shouldTruncate: spec.shouldTruncate }),
    ...(spec.canSort !== undefined && { canSort: spec.canSort }),
  };
}

function formatNumberCell<Row>(params: {
  readonly value: number | null | undefined;
  readonly row: Row;
  readonly locale: string;
  readonly format: NumberColumnSpec<Row>['format'];
  readonly fallback: string;
}): string {
  const { value, row, locale, format, fallback } = params;

  if (value === null || value === undefined || !Number.isFinite(value)) {
    return fallback;
  }

  if (typeof format === 'function') {
    return format(value, row);
  }

  return new Intl.NumberFormat(locale, format).format(value);
}

/**
 * Declarative column factories for `CollectionPage`, `CollectionSection`, and `DataTable`. Guarantees single-line
 * truncation, tabular numerals, right-aligned numbers/timestamps, relative time with tooltips, and non-wrapping
 * copyable IDs.
 */
export const tableColumns = {
  primary<Row, CanSort extends boolean = false>(spec: PrimaryColumnSpec<Row, CanSort>): BrandedColumn<Row, CanSort> {
    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'primary',
      ...baseColumnProps(spec),
      sortValue: (row) => spec.text(row),
      cell: (row): ReactNode => {
        const secondary = spec.secondary?.(row) ?? undefined;

        return <DataTableText secondary={secondary}>{spec.text(row)}</DataTableText>;
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  text<Row, CanSort extends boolean = false>(spec: TextColumnSpec<Row, CanSort>): BrandedColumn<Row, CanSort> {
    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'text',
      ...baseColumnProps(spec),
      sortValue: (row) => spec.text(row),
      cell: (row): ReactNode => {
        const value = spec.text(row);
        const secondary = spec.secondary?.(row) ?? undefined;

        return <DataTableText secondary={secondary}>{value ?? spec.fallback ?? '—'}</DataTableText>;
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  status<Row, CanSort extends boolean = false>(spec: StatusColumnSpec<Row, CanSort>): BrandedColumn<Row, CanSort> {
    const variant = spec.variant ?? 'status';

    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'status',
      ...baseColumnProps(spec),
      sortValue: (row) => spec.value(row),
      cell: (row): ReactNode => {
        const text = spec.value(row);

        if (text === null || text === undefined || text.length === 0) {
          return <DataTableText>{spec.fallback ?? '—'}</DataTableText>;
        }

        const tone = spec.tone(row);

        return variant === 'badge' ? <Badge tone={tone}>{text}</Badge> : <Status tone={tone}>{text}</Status>;
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  badge<Row, CanSort extends boolean = false>(spec: BadgeColumnSpec<Row, CanSort>): BrandedColumn<Row, CanSort> {
    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'status',
      ...baseColumnProps(spec),
      sortValue: (row) => spec.value(row),
      cell: (row): ReactNode => {
        const text = spec.value(row);

        if (text === null || text === undefined || text.length === 0) {
          return <DataTableText>{spec.fallback ?? '—'}</DataTableText>;
        }

        const tone = spec.tone === undefined ? 'neutral' : spec.tone(row);

        return <Badge tone={tone}>{text}</Badge>;
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  identifier<Row, CanSort extends boolean = false>(
    spec: IdentifierColumnSpec<Row, CanSort>,
  ): BrandedColumn<Row, CanSort> {
    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'text',
      ...baseColumnProps(spec),
      sortValue: (row) => spec.value(row),
      cell: (row): ReactNode => {
        const raw = spec.value(row);

        if (raw === null || raw === undefined || raw.length === 0) {
          return <DataTableText>{spec.fallback ?? '—'}</DataTableText>;
        }

        const shown = spec.display === undefined ? raw : spec.display(raw);

        return <Identifier title={raw}>{shown}</Identifier>;
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  copyId<Row, CanSort extends boolean = false>(spec: CopyIdColumnSpec<Row, CanSort>): BrandedColumn<Row, CanSort> {
    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'text',
      ...baseColumnProps(spec),
      sortValue: (row) => spec.value(row),
      cell: (row): ReactNode => {
        const raw = spec.value(row);

        if (raw === null || raw === undefined || raw.length === 0) {
          return <DataTableText>{spec.fallback ?? '—'}</DataTableText>;
        }

        const shown = spec.display === undefined ? raw : spec.display(raw);
        const ariaLabel = spec.copyLabel === undefined ? spec.label : spec.copyLabel(row);

        return (
          <span {...stylex.props(styles.copyRow)}>
            <span title={raw} {...stylex.props(styles.copyText)}>
              {shown}
            </span>
            <CopyValue value={raw} display="icon" label={ariaLabel} />
          </span>
        );
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  number<Row, CanSort extends boolean = false>(spec: NumberColumnSpec<Row, CanSort>): BrandedColumn<Row, CanSort> {
    const locale = spec.locale ?? 'en-US';
    const fallback = spec.fallback ?? '—';

    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'number',
      ...baseColumnProps(spec),
      sortValue: (row) => {
        const value = spec.value(row);

        return value === null || value === undefined || !Number.isFinite(value) ? null : value;
      },
      cell: (row): ReactNode => {
        const secondary = spec.secondary?.(row) ?? undefined;

        return (
          <DataTableText secondary={secondary}>
            {formatNumberCell({ value: spec.value(row), row, locale, format: spec.format, fallback })}
          </DataTableText>
        );
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  bar<Row, CanSort extends boolean = false>(spec: BarColumnSpec<Row, CanSort>): BrandedColumn<Row, CanSort> {
    const locale = spec.locale ?? 'en-US';
    const fallback = spec.fallback ?? '—';

    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'number',
      minimumWidth: spec.minWidth ?? 168,
      ...baseColumnProps(spec),
      sortValue: (row) => {
        const value = spec.value(row);

        return value === null || value === undefined || !Number.isFinite(value) ? null : value;
      },
      cell: (row): ReactNode => {
        const raw = spec.value(row);
        const value = raw === null || raw === undefined || !Number.isFinite(raw) ? null : raw;
        const formatted = formatNumberCell({ value, row, locale, format: spec.format, fallback });
        const tone = spec.tone === undefined ? 'neutral' : spec.tone(row);

        return <BarMeter value={value} domain={spec.domain} formattedValue={formatted} tone={tone} />;
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  progress<Row, CanSort extends boolean = false>(spec: ProgressColumnSpec<Row, CanSort>): BrandedColumn<Row, CanSort> {
    const fallback = spec.fallback ?? '—';

    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'number',
      minimumWidth: spec.minWidth ?? 156,
      ...baseColumnProps(spec),
      sortValue: (row) => {
        const done = spec.completed(row);
        const total = spec.total(row);

        if (
          done === null ||
          done === undefined ||
          total === null ||
          total === undefined ||
          !Number.isFinite(done) ||
          !Number.isFinite(total) ||
          total <= 0
        ) {
          return null;
        }

        return done / total;
      },
      cell: (row): ReactNode => {
        const done = spec.completed(row);
        const total = spec.total(row);

        if (
          done === null ||
          done === undefined ||
          total === null ||
          total === undefined ||
          !Number.isFinite(done) ||
          !Number.isFinite(total) ||
          total <= 0
        ) {
          return <DataTableText>{fallback}</DataTableText>;
        }

        const ratio = Math.max(0, Math.min(1, done / total));
        const formatted = formatRatioValue(done, total, fallback);

        return (
          <BarMeter
            value={ratio}
            domain={[0, 1]}
            formattedValue={formatted}
            tone={ratio >= 1 ? 'positive' : 'neutral'}
          />
        );
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  benchmark<Row, CanSort extends boolean = false>(
    spec: BenchmarkColumnSpec<Row, CanSort>,
  ): BrandedColumn<Row, CanSort> {
    const locale = spec.locale ?? 'en-US';

    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'number',
      minimumWidth: spec.minWidth ?? 224,
      ...baseColumnProps(spec),
      sortValue:
        spec.sortValue ??
        ((row) => {
          const raw = spec.value(row);

          return raw === null || raw === undefined || !Number.isFinite(raw) ? null : raw;
        }),
      cell: (row): ReactNode => {
        const raw = spec.value(row);
        const value = raw === undefined ? null : raw;
        const poolSize = spec.poolSize !== undefined ? resolveValue(spec.poolSize, row) : undefined;
        const deltaLabel = spec.deltaLabel?.(row) ?? undefined;
        const rankLabel = spec.rankLabel?.(row) ?? undefined;
        const ariaLabel = spec.ariaLabel?.(row);

        return (
          <span data-benchmark-cell-align="end" {...stylex.props(styles.endAlignedCell)}>
            <BenchmarkCell
              value={value}
              min={resolveValue(spec.min, row)}
              max={resolveValue(spec.max, row)}
              baseline={resolveValue(spec.baseline, row)}
              locale={locale}
              {...(poolSize !== undefined && { poolSize })}
              {...(deltaLabel !== undefined && { deltaLabel })}
              {...(rankLabel !== undefined && { rankLabel })}
              {...(spec.format !== undefined && { format: spec.format })}
              {...(ariaLabel !== undefined && { ariaLabel })}
            />
          </span>
        );
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  outcomeStrip<Row, CanSort extends boolean = false>(
    spec: OutcomeStripColumnSpec<Row, CanSort>,
  ): BrandedColumn<Row, CanSort> {
    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'status',
      minimumWidth: spec.minWidth ?? 168,
      isFlexibleTrack: true,
      ...baseColumnProps(spec),
      ...(spec.sortValue !== undefined && { sortValue: spec.sortValue }),
      cell: (row): ReactNode => <OutcomeStripCell {...spec.strip(row)} />,
    }) as BrandedColumn<Row, CanSort>;
  },

  metric<Row, CanSort extends boolean = false>(spec: MetricColumnSpec<Row, CanSort>): BrandedColumn<Row, CanSort> {
    const fallback = spec.fallback ?? '—';

    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'number',
      minimumWidth: spec.minWidth ?? DEFAULT_METRIC_MIN_WIDTH,
      ...baseColumnProps(spec),
      ...(spec.sortValue !== undefined && { sortValue: spec.sortValue }),
      cell: (row): ReactNode => {
        const raw = spec.value(row);
        const display = raw === null || raw === undefined || raw.length === 0 ? fallback : raw;
        const secondary = spec.secondary?.(row) ?? undefined;

        return <DataTableText secondary={secondary}>{display}</DataTableText>;
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  percent<Row, CanSort extends boolean = false>(spec: PercentColumnSpec<Row, CanSort>): BrandedColumn<Row, CanSort> {
    const scale = spec.scale ?? '0-1';
    const fallback = spec.fallback ?? '—';

    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'number',
      ...(spec.minWidth !== undefined && { minimumWidth: spec.minWidth }),
      ...baseColumnProps(spec),
      sortValue: (row) => {
        const raw = spec.value(row);

        if (raw === null || raw === undefined || !Number.isFinite(raw)) {
          return null;
        }

        return scale === '0-1' ? raw * PERCENT_SCALE : raw;
      },
      cell: (row): ReactNode => {
        const secondary = spec.secondary?.(row) ?? undefined;

        return (
          <DataTableText secondary={secondary}>
            {formatPercentValue(spec.value(row), {
              columnId: spec.id,
              scale,
              allowOver100: spec.allowOver100,
              decimals: spec.decimals,
              fallback,
            })}
          </DataTableText>
        );
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  ratio<Row, CanSort extends boolean = false>(spec: RatioColumnSpec<Row, CanSort>): BrandedColumn<Row, CanSort> {
    const fallback = spec.fallback ?? '—';

    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'number',
      ...(spec.minWidth !== undefined && { minimumWidth: spec.minWidth }),
      ...baseColumnProps(spec),
      sortValue: (row) => {
        const num = spec.numerator(row);
        const den = spec.denominator(row);

        if (
          num === null ||
          num === undefined ||
          den === null ||
          den === undefined ||
          !Number.isFinite(num) ||
          !Number.isFinite(den)
        ) {
          return null;
        }

        return den === 0 ? 0 : num / den;
      },
      cell: (row): ReactNode => {
        const secondary = spec.secondary?.(row) ?? undefined;

        return (
          <DataTableText secondary={secondary}>
            {formatRatioValue(spec.numerator(row), spec.denominator(row), fallback)}
          </DataTableText>
        );
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  duration<Row, CanSort extends boolean = false>(spec: DurationColumnSpec<Row, CanSort>): BrandedColumn<Row, CanSort> {
    const fallback = spec.fallback ?? '—';

    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'number',
      ...(spec.minWidth !== undefined && { minimumWidth: spec.minWidth }),
      ...baseColumnProps(spec),
      sortValue: (row) => {
        const ms = spec.ms(row);

        return ms === null || ms === undefined || !Number.isFinite(ms) ? null : ms;
      },
      cell: (row): ReactNode => {
        const secondary = spec.secondary?.(row) ?? undefined;

        return <DataTableText secondary={secondary}>{formatDurationValue(spec.ms(row), fallback)}</DataTableText>;
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  currency<Row, CanSort extends boolean = false>(spec: CurrencyColumnSpec<Row, CanSort>): BrandedColumn<Row, CanSort> {
    const fallback = spec.fallback ?? '—';

    function resolveUsd(row: Row): number | null {
      if (spec.usd !== undefined) {
        const amount = spec.usd(row);

        return amount === null || amount === undefined || !Number.isFinite(amount) ? null : amount;
      }

      const micro = spec.microUsd(row);

      return microUsdToUsd(micro);
    }

    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'number',
      ...(spec.minWidth !== undefined && { minimumWidth: spec.minWidth }),
      ...baseColumnProps(spec),
      sortValue: resolveUsd,
      cell: (row): ReactNode => {
        const secondary = spec.secondary?.(row) ?? undefined;

        return (
          <DataTableText secondary={secondary}>
            {formatCurrencyValue(resolveUsd(row), { decimals: spec.decimals, locale: spec.locale, fallback })}
          </DataTableText>
        );
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  timestamp<Row, CanSort extends boolean = false>(
    spec: TimestampColumnSpec<Row, CanSort>,
  ): BrandedColumn<Row, CanSort> {
    const locale = spec.locale ?? 'en-US';

    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: 'timestamp',
      ...baseColumnProps(spec),
      sortValue: (row) => {
        const ms = spec.ms(row);

        return ms === null || ms === undefined || !Number.isFinite(ms) ? null : ms;
      },
      cell: (row): ReactNode => {
        const formatted = formatTimestampParts({
          ms: spec.ms(row),
          locale,
          format: spec.format,
          tooltip: spec.tooltip,
          nowMs: spec.nowMs,
        });

        if (formatted === null) {
          return <DataTableText>{spec.fallback ?? '—'}</DataTableText>;
        }

        return (
          <Timestamp
            dateTime={formatted.iso}
            label={formatted.label}
            {...(formatted.title !== undefined && { title: formatted.title })}
          />
        );
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  link<Row, CanSort extends boolean = false>(spec: LinkColumnSpec<Row, CanSort>): BrandedColumn<Row, CanSort> {
    const missingHref = spec.missingHref ?? 'dash';

    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: spec.role ?? 'text',
      ...baseColumnProps(spec),
      sortValue: (row) => spec.text(row),
      cell: (row): ReactNode => {
        const href = spec.href(row);
        const text = spec.text(row);

        const hasText = text !== null && text !== undefined && text.length > 0;
        const hasHref = href !== null && href !== undefined && href.trim().length > 0;

        if (!hasText) {
          return <DataTableText>—</DataTableText>;
        }

        if (!hasHref) {
          return <DataTableText>{missingHref === 'text' ? text : '—'}</DataTableText>;
        }

        const isExternal = typeof spec.isExternal === 'function' ? spec.isExternal(row) : spec.isExternal === true;

        return (
          <span {...stylex.props(styles.linkWrap)}>
            <TextLink
              href={href}
              title={text}
              {...(isExternal && { target: '_blank', rel: 'noreferrer' })}
              {...(!isExternal &&
                spec.onNavigate !== undefined && {
                  onNavigate: () => {
                    spec.onNavigate?.(row, href);
                  },
                })}
            >
              {text}
            </TextLink>
          </span>
        );
      },
    }) as BrandedColumn<Row, CanSort>;
  },

  unsafeCell<Row, CanSort extends boolean = false>(
    spec: UnsafeCellColumnSpec<Row, CanSort>,
  ): BrandedColumn<Row, CanSort> {
    if (spec.reason.trim().length === 0) {
      throw new Error('tableColumns.unsafeCell requires a non-empty reason.');
    }

    return createInternalTableColumn({
      id: spec.id,
      label: spec.label,
      role: spec.role ?? 'text',
      ...baseColumnProps(spec),
      ...(spec.sortValue !== undefined && { sortValue: spec.sortValue }),
      cell: spec.cell,
    }) as BrandedColumn<Row, CanSort>;
  },
} as const;
