import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { Badge, CopyValue, Identifier, Status, TextLink } from '../../core/src/index.ts';
import { spacing } from '../../foundations/src/tokens.stylex.ts';
import {
  formatCurrencyValue,
  formatDurationValue,
  formatPercentValue,
  formatRatioValue,
  microUsdToUsd,
} from './column-formatters.ts';
import { DEFAULT_METRIC_MIN_WIDTH } from './data-table-geometry.ts';
import type { DataTableColumn, DataTableColumnRole } from './data-table-layout.tsx';
import { DataTableText } from './data-table-text.tsx';
import { Timestamp } from './timestamp.tsx';

const styles = stylex.create({
  copyRow: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs, maxWidth: '100%', minWidth: 0 },
  copyText: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
});

type StatusTone = 'neutral' | 'positive' | 'warning' | 'negative';
type BadgeTone = StatusTone;

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const DAYS_PER_MONTH = 30;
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
  readonly sortValue?: ((row: Row) => number | null | undefined) | undefined;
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

type LinkColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly text: (row: Row) => string | null | undefined;
  readonly href: (row: Row) => string | null | undefined;
  readonly isExternal?: boolean | undefined;
};

type UnsafeCellColumnSpec<Row, CanSort extends boolean = false> = BaseColumnSpec<CanSort> & {
  readonly role?: DataTableColumnRole | undefined;
  /** Required explanation for why a standard `tableColumns.*` factory does not fit. */
  readonly reason: string;
  readonly cell: (row: Row) => ReactNode;
};

function baseColumnProps<CanSort extends boolean = false>(
  spec: BaseColumnSpec<CanSort>,
): Pick<DataTableColumn<never>, 'width' | 'isSecondary' | 'shouldTruncate'> & { readonly canSort?: CanSort } {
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

function formatRelativeTime(ms: number, nowMs: number, locale: string): string {
  const deltaSeconds = Math.round((ms - nowMs) / MS_PER_SECOND);
  const absSeconds = Math.abs(deltaSeconds);

  if (absSeconds < SECONDS_PER_MINUTE) {
    return 'just now';
  }

  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'narrow' });
  const minutes = Math.round(deltaSeconds / SECONDS_PER_MINUTE);

  if (Math.abs(minutes) < MINUTES_PER_HOUR) {
    return formatter.format(minutes, 'minute');
  }

  const hours = Math.round(minutes / MINUTES_PER_HOUR);

  if (Math.abs(hours) < HOURS_PER_DAY) {
    return formatter.format(hours, 'hour');
  }

  const days = Math.round(hours / HOURS_PER_DAY);

  if (Math.abs(days) < DAYS_PER_MONTH) {
    return formatter.format(days, 'day');
  }

  return new Date(ms).toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatTimestampCell(params: {
  readonly ms: number | null | undefined;
  readonly locale: string;
  readonly format: TimestampColumnSpec<never>['format'];
  readonly tooltip: TimestampColumnSpec<never>['tooltip'];
  readonly nowMs: number | undefined;
}): { readonly iso: string; readonly label: string; readonly title: string | undefined } | null {
  const { ms, locale, format, tooltip, nowMs } = params;

  if (ms === null || ms === undefined || !Number.isFinite(ms)) {
    return null;
  }

  const date = new Date(ms);
  const iso = date.toISOString();

  const full = date.toLocaleString(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const label =
    typeof format === 'function'
      ? format(ms)
      : format === 'relative'
        ? formatRelativeTime(ms, nowMs ?? Date.now(), locale)
        : date.toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  const title =
    typeof tooltip === 'function'
      ? tooltip(ms)
      : tooltip === false
        ? undefined
        : tooltip === true || format === 'relative'
          ? full
          : undefined;

  return { iso, label, title };
}

/**
 * Declarative column factories for `CollectionPage`, `CollectionSection`, and `DataTable`. Guarantees single-line
 * truncation, tabular numerals, right-aligned numbers/timestamps, relative time with tooltips, and non-wrapping
 * copyable IDs.
 */
export const tableColumns = {
  primary<Row, CanSort extends boolean = false>(
    spec: PrimaryColumnSpec<Row, CanSort>,
  ): DataTableColumn<Row> & { readonly canSort?: CanSort } {
    return {
      id: spec.id,
      label: spec.label,
      role: 'primary',
      ...baseColumnProps(spec),
      cell: (row): ReactNode => {
        const secondary = spec.secondary?.(row) ?? undefined;

        return <DataTableText secondary={secondary}>{spec.text(row)}</DataTableText>;
      },
    };
  },

  text<Row, CanSort extends boolean = false>(
    spec: TextColumnSpec<Row, CanSort>,
  ): DataTableColumn<Row> & { readonly canSort?: CanSort } {
    return {
      id: spec.id,
      label: spec.label,
      role: 'text',
      ...baseColumnProps(spec),
      cell: (row): ReactNode => {
        const value = spec.text(row);
        const secondary = spec.secondary?.(row) ?? undefined;

        return <DataTableText secondary={secondary}>{value ?? spec.fallback ?? '—'}</DataTableText>;
      },
    };
  },

  status<Row, CanSort extends boolean = false>(
    spec: StatusColumnSpec<Row, CanSort>,
  ): DataTableColumn<Row> & { readonly canSort?: CanSort } {
    const variant = spec.variant ?? 'status';

    return {
      id: spec.id,
      label: spec.label,
      role: 'status',
      ...baseColumnProps(spec),
      cell: (row): ReactNode => {
        const text = spec.value(row);

        if (text === null || text === undefined || text.length === 0) {
          return <DataTableText>{spec.fallback ?? '—'}</DataTableText>;
        }

        const tone = spec.tone(row);

        return variant === 'badge' ? <Badge tone={tone}>{text}</Badge> : <Status tone={tone}>{text}</Status>;
      },
    };
  },

  badge<Row, CanSort extends boolean = false>(
    spec: BadgeColumnSpec<Row, CanSort>,
  ): DataTableColumn<Row> & { readonly canSort?: CanSort } {
    return {
      id: spec.id,
      label: spec.label,
      role: 'status',
      ...baseColumnProps(spec),
      cell: (row): ReactNode => {
        const text = spec.value(row);

        if (text === null || text === undefined || text.length === 0) {
          return <DataTableText>{spec.fallback ?? '—'}</DataTableText>;
        }

        const tone = spec.tone === undefined ? 'neutral' : spec.tone(row);

        return <Badge tone={tone}>{text}</Badge>;
      },
    };
  },

  identifier<Row, CanSort extends boolean = false>(
    spec: IdentifierColumnSpec<Row, CanSort>,
  ): DataTableColumn<Row> & { readonly canSort?: CanSort } {
    return {
      id: spec.id,
      label: spec.label,
      role: 'text',
      ...baseColumnProps(spec),
      cell: (row): ReactNode => {
        const raw = spec.value(row);

        if (raw === null || raw === undefined || raw.length === 0) {
          return <DataTableText>{spec.fallback ?? '—'}</DataTableText>;
        }

        const shown = spec.display === undefined ? raw : spec.display(raw);

        return <Identifier title={raw}>{shown}</Identifier>;
      },
    };
  },

  copyId<Row, CanSort extends boolean = false>(
    spec: CopyIdColumnSpec<Row, CanSort>,
  ): DataTableColumn<Row> & { readonly canSort?: CanSort } {
    return {
      id: spec.id,
      label: spec.label,
      role: 'text',
      ...baseColumnProps(spec),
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
    };
  },

  number<Row, CanSort extends boolean = false>(
    spec: NumberColumnSpec<Row, CanSort>,
  ): DataTableColumn<Row> & { readonly canSort?: CanSort } {
    const locale = spec.locale ?? 'en-US';
    const fallback = spec.fallback ?? '—';

    return {
      id: spec.id,
      label: spec.label,
      role: 'number',
      ...baseColumnProps(spec),
      cell: (row): ReactNode => {
        const secondary = spec.secondary?.(row) ?? undefined;

        return (
          <DataTableText secondary={secondary}>
            {formatNumberCell({ value: spec.value(row), row, locale, format: spec.format, fallback })}
          </DataTableText>
        );
      },
    };
  },

  metric<Row, CanSort extends boolean = false>(
    spec: MetricColumnSpec<Row, CanSort>,
  ): DataTableColumn<Row> & { readonly canSort?: CanSort } {
    const fallback = spec.fallback ?? '—';

    return {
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
    };
  },

  percent<Row, CanSort extends boolean = false>(
    spec: PercentColumnSpec<Row, CanSort>,
  ): DataTableColumn<Row> & { readonly canSort?: CanSort } {
    const scale = spec.scale ?? '0-1';
    const fallback = spec.fallback ?? '—';

    return {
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
    };
  },

  ratio<Row, CanSort extends boolean = false>(
    spec: RatioColumnSpec<Row, CanSort>,
  ): DataTableColumn<Row> & { readonly canSort?: CanSort } {
    const fallback = spec.fallback ?? '—';

    return {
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
    };
  },

  duration<Row, CanSort extends boolean = false>(
    spec: DurationColumnSpec<Row, CanSort>,
  ): DataTableColumn<Row> & { readonly canSort?: CanSort } {
    const fallback = spec.fallback ?? '—';

    return {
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
    };
  },

  currency<Row, CanSort extends boolean = false>(
    spec: CurrencyColumnSpec<Row, CanSort>,
  ): DataTableColumn<Row> & { readonly canSort?: CanSort } {
    const fallback = spec.fallback ?? '—';

    function resolveUsd(row: Row): number | null {
      if (spec.usd !== undefined) {
        const amount = spec.usd(row);

        return amount === null || amount === undefined || !Number.isFinite(amount) ? null : amount;
      }

      const micro = spec.microUsd(row);

      return microUsdToUsd(micro);
    }

    return {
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
    };
  },

  timestamp<Row, CanSort extends boolean = false>(
    spec: TimestampColumnSpec<Row, CanSort>,
  ): DataTableColumn<Row> & { readonly canSort?: CanSort } {
    const locale = spec.locale ?? 'en-US';

    return {
      id: spec.id,
      label: spec.label,
      role: 'timestamp',
      ...baseColumnProps(spec),
      cell: (row): ReactNode => {
        const formatted = formatTimestampCell({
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
    };
  },

  link<Row, CanSort extends boolean = false>(
    spec: LinkColumnSpec<Row, CanSort>,
  ): DataTableColumn<Row> & { readonly canSort?: CanSort } {
    return {
      id: spec.id,
      label: spec.label,
      role: 'text',
      ...baseColumnProps(spec),
      cell: (row): ReactNode => {
        const href = spec.href(row);
        const text = spec.text(row);

        const hasHref = href !== null && href !== undefined;
        const hasText = text !== null && text !== undefined;

        if (!hasHref || !hasText) {
          return <DataTableText>—</DataTableText>;
        }

        return (
          <TextLink href={href} {...(spec.isExternal === true && { target: '_blank', rel: 'noreferrer' })}>
            {text}
          </TextLink>
        );
      },
    };
  },

  unsafeCell<Row, CanSort extends boolean = false>(
    spec: UnsafeCellColumnSpec<Row, CanSort>,
  ): DataTableColumn<Row> & { readonly canSort?: CanSort } {
    if (spec.reason.trim().length === 0) {
      throw new Error('tableColumns.unsafeCell requires a non-empty reason.');
    }

    return { id: spec.id, label: spec.label, role: spec.role ?? 'text', ...baseColumnProps(spec), cell: spec.cell };
  },
} as const;
