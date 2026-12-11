import { createElement } from 'react';
import type { ComponentType, ReactNode } from 'react';
import {
  formatCurrency,
  formatDuration,
  formatPercent,
  formatRatio,
  formatTimestampParts,
  microUsdToUsd,
  resolveTimestampMs,
} from './column-formatters.ts';
import type { TimestampFormatOption, TimestampInput } from './column-formatters.ts';
import { createInternalDetailItem } from './detail-item-registry.ts';
import type { DetailItem } from './detail-item-registry.ts';

export type DetailStatusTone = 'neutral' | 'positive' | 'warning' | 'negative';

export type DetailFallbackOptions = { readonly fallback?: string | undefined };

export type DetailPercentOptions = {
  /** Input scale: `'0-1'` (default, unit scale) or `'0-100'`. Throws a `RangeError` outside production if `|value| > 1` on `'0-1'`. */
  readonly scale?: '0-1' | '0-100' | undefined;
  readonly allowOver100?: boolean | undefined;
  readonly decimals?: number | undefined;
  readonly fallback?: string | undefined;
};

export type DetailCurrencyOptions = (
  | { readonly usd: number | null | undefined; readonly microUsd?: never }
  | { readonly microUsd: number | null | undefined; readonly usd?: never }
) & {
  readonly decimals?: number | undefined;
  readonly locale?: string | undefined;
  readonly fallback?: string | undefined;
};

export type DetailCopyIdOptions = {
  readonly display?: ((value: string) => string) | undefined;
  readonly copyLabel?: string | undefined;
  readonly fallback?: string | undefined;
};

export type DetailTimestampOptions = {
  readonly format?: TimestampFormatOption | undefined;
  readonly tooltip?: boolean | ((ms: number) => string) | undefined;
  readonly locale?: string | undefined;
  readonly nowMs?: number | undefined;
  readonly fallback?: string | undefined;
};

export type DetailLinkOptions = { readonly isExternal?: boolean | undefined; readonly fallback?: string | undefined };

export type DetailItemsComponents = {
  readonly CopyValue: ComponentType<{ readonly value: string; readonly label: string; readonly children?: ReactNode }>;
  readonly Identifier: ComponentType<{ readonly title?: string; readonly children?: ReactNode }>;
  readonly Status: ComponentType<{ readonly tone?: DetailStatusTone; readonly children?: ReactNode }>;
  readonly Timestamp: ComponentType<{ readonly dateTime: string; readonly label: string; readonly title?: string }>;
  readonly TextLink: ComponentType<{
    readonly href: string;
    readonly onNavigate?: (() => void) | undefined;
    readonly target?: string;
    readonly rel?: string;
    readonly children?: ReactNode;
  }>;
};

export type DetailItemsBuilder = {
  readonly text: (
    label: string,
    value: string | number | null | undefined,
    options?: DetailFallbackOptions,
  ) => DetailItem;
  readonly percent: (label: string, value: number | null | undefined, options?: DetailPercentOptions) => DetailItem;
  readonly ratio: (
    label: string,
    numerator: number | null | undefined,
    denominator: number | null | undefined,
    options?: DetailFallbackOptions,
  ) => DetailItem;
  readonly duration: (label: string, ms: number | null | undefined, options?: DetailFallbackOptions) => DetailItem;
  readonly currency: (label: string, options: DetailCurrencyOptions) => DetailItem;
  readonly copyId: (label: string, value: string | null | undefined, options?: DetailCopyIdOptions) => DetailItem;
  readonly status: (
    label: string,
    statusLabel: string | null | undefined,
    tone?: DetailStatusTone,
    options?: DetailFallbackOptions,
  ) => DetailItem;
  readonly timestamp: (label: string, date: TimestampInput, options?: DetailTimestampOptions) => DetailItem;
  readonly link: (
    label: string,
    text: string | null | undefined,
    href: string | null | undefined,
    onNavigate?: (() => void) | undefined,
    options?: DetailLinkOptions,
  ) => DetailItem;
};

const DEFAULT_FALLBACK = '—';

/**
 * Pure factory constructing the typed `detailItems.*` builders from UI components and the canonical `column-formatters`
 * functions so `<Details items={[...]} />` shares identical formatting and scale guards with `tableColumns.*`.
 */
export function createDetailItems(components: DetailItemsComponents): DetailItemsBuilder {
  const { CopyValue, Identifier, Status, Timestamp, TextLink } = components;

  return {
    text(label, value, options) {
      const fallback = options?.fallback ?? DEFAULT_FALLBACK;

      if (value === null || value === undefined) {
        return createInternalDetailItem(label, fallback);
      }

      if (typeof value === 'number') {
        return createInternalDetailItem(label, Number.isFinite(value) ? String(value) : fallback);
      }

      return createInternalDetailItem(label, value.length === 0 ? fallback : value);
    },

    percent(label, value, options) {
      return createInternalDetailItem(
        label,
        formatPercent(value, {
          columnId: label,
          source: 'detailItems.percent',
          scale: options?.scale,
          allowOver100: options?.allowOver100,
          decimals: options?.decimals,
          fallback: options?.fallback,
        }),
      );
    },

    ratio(label, numerator, denominator, options) {
      return createInternalDetailItem(label, formatRatio(numerator, denominator, options?.fallback));
    },

    duration(label, ms, options) {
      return createInternalDetailItem(label, formatDuration(ms, options?.fallback));
    },

    currency(label, options) {
      const usd = options.usd !== undefined ? options.usd : microUsdToUsd(options.microUsd);

      return createInternalDetailItem(
        label,
        formatCurrency(usd, { decimals: options.decimals, locale: options.locale, fallback: options.fallback }),
      );
    },

    copyId(label, value, options) {
      if (value === null || value === undefined || value.length === 0) {
        return createInternalDetailItem(label, options?.fallback ?? DEFAULT_FALLBACK);
      }

      const shown = options?.display === undefined ? value : options.display(value);

      return createInternalDetailItem(
        label,
        createElement(
          CopyValue,
          { value, label: options?.copyLabel ?? label },
          createElement(Identifier, { title: value }, shown),
        ),
      );
    },

    status(label, statusLabel, tone = 'neutral', options) {
      if (statusLabel === null || statusLabel === undefined || statusLabel.length === 0) {
        return createInternalDetailItem(label, options?.fallback ?? DEFAULT_FALLBACK);
      }

      return createInternalDetailItem(label, createElement(Status, { tone }, statusLabel));
    },

    timestamp(label, date, options) {
      const formatted = formatTimestampParts({
        ms: resolveTimestampMs(date),
        locale: options?.locale,
        format: options?.format,
        tooltip: options?.tooltip,
        nowMs: options?.nowMs,
      });

      if (formatted === null) {
        return createInternalDetailItem(label, options?.fallback ?? DEFAULT_FALLBACK);
      }

      return createInternalDetailItem(
        label,
        createElement(Timestamp, {
          dateTime: formatted.iso,
          label: formatted.label,
          ...(formatted.title !== undefined && { title: formatted.title }),
        }),
      );
    },

    link(label, text, href, onNavigate, options) {
      if (
        text === null ||
        text === undefined ||
        text.length === 0 ||
        href === null ||
        href === undefined ||
        href.length === 0
      ) {
        return createInternalDetailItem(label, options?.fallback ?? DEFAULT_FALLBACK);
      }

      return createInternalDetailItem(
        label,
        createElement(
          TextLink,
          {
            href,
            ...(onNavigate !== undefined && { onNavigate }),
            ...(options?.isExternal === true && { target: '_blank', rel: 'noreferrer' }),
          },
          text,
        ),
      );
    },
  };
}
