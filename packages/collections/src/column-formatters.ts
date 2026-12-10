const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const PERCENT_SCALE = 100;
const DEFAULT_PERCENT_DECIMALS = 1;
const DEFAULT_CURRENCY_DECIMALS = 2;
export const MICRO_USD_PER_USD = 1_000_000;
const MS_PER_MINUTE = MS_PER_SECOND * SECONDS_PER_MINUTE;
const MS_PER_HOUR = MS_PER_MINUTE * MINUTES_PER_HOUR;
const SECONDS_ROLLOVER_THRESHOLD = 59.95;

type GlobalWithProcess = {
  readonly process?: { readonly env?: Readonly<Record<string, string | undefined>> } | undefined;
};

function isProductionEnv(): boolean {
  return (globalThis as GlobalWithProcess).process?.env?.['NODE_ENV'] === 'production';
}

export function formatPercentValue(
  value: number | null | undefined,
  options: {
    readonly columnId?: string | undefined;
    readonly scale?: '0-1' | '0-100' | undefined;
    readonly allowOver100?: boolean | undefined;
    readonly decimals?: number | undefined;
    readonly fallback?: string | undefined;
  } = {},
): string {
  const fallback = options.fallback ?? '—';

  if (value === null || value === undefined || !Number.isFinite(value)) {
    return fallback;
  }

  const scale = options.scale ?? '0-1';
  const allowOver100 = options.allowOver100 === true;

  if (scale === '0-1' && !allowOver100 && Math.abs(value) > 1) {
    const columnHint =
      options.columnId === undefined ? 'tableColumns.percent' : `tableColumns.percent("${options.columnId}")`;
    const message = `${columnHint} received ${value} with default scale "0-1". Pass scale: "0-100" for 0-100 inputs or allowOver100: true for ratios above 100%.`;

    if (!isProductionEnv()) {
      throw new RangeError(message);
    }

    console.error(message);
  }

  const decimals = options.decimals ?? DEFAULT_PERCENT_DECIMALS;
  const scaled = scale === '0-1' ? value * PERCENT_SCALE : value;
  const normalized = Math.abs(scaled) < 10 ** -(decimals + 1) ? 0 : scaled;

  return `${normalized.toFixed(decimals)}%`;
}

export function formatRatioValue(
  numerator: number | null | undefined,
  denominator: number | null | undefined,
  fallback = '—',
): string {
  if (
    numerator === null ||
    numerator === undefined ||
    denominator === null ||
    denominator === undefined ||
    !Number.isFinite(numerator) ||
    !Number.isFinite(denominator)
  ) {
    return fallback;
  }

  const formatter = new Intl.NumberFormat('en-US');

  return `${formatter.format(numerator)} / ${formatter.format(denominator)}`;
}

export function formatDurationValue(ms: number | null | undefined, fallback = '—'): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) {
    return fallback;
  }

  const sign = ms < 0 ? '-' : '';
  const abs = Math.abs(ms);

  if (abs < MS_PER_SECOND) {
    return `${sign}${Math.round(abs)}ms`;
  }

  if (abs < MS_PER_MINUTE) {
    const seconds = abs / MS_PER_SECOND;

    if (seconds >= SECONDS_ROLLOVER_THRESHOLD) {
      return `${sign}1m`;
    }

    return `${sign}${seconds.toFixed(1)}s`;
  }

  if (abs < MS_PER_HOUR) {
    const totalSeconds = Math.round(abs / MS_PER_SECOND);

    if (totalSeconds >= SECONDS_PER_MINUTE * MINUTES_PER_HOUR) {
      return `${sign}1h`;
    }

    const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
    const remSeconds = totalSeconds % SECONDS_PER_MINUTE;

    return remSeconds === 0 ? `${sign}${minutes}m` : `${sign}${minutes}m ${remSeconds}s`;
  }

  const totalMinutes = Math.round(abs / MS_PER_MINUTE);
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const remMinutes = totalMinutes % MINUTES_PER_HOUR;

  return remMinutes === 0 ? `${sign}${hours}h` : `${sign}${hours}h ${remMinutes}m`;
}

export function formatCurrencyValue(
  usd: number | null | undefined,
  options: {
    readonly decimals?: number | undefined;
    readonly locale?: string | undefined;
    readonly fallback?: string | undefined;
  } = {},
): string {
  const fallback = options.fallback ?? '—';

  if (usd === null || usd === undefined || !Number.isFinite(usd)) {
    return fallback;
  }

  const decimals = options.decimals ?? DEFAULT_CURRENCY_DECIMALS;
  const locale = options.locale ?? 'en-US';
  const normalized = Math.abs(usd) < 10 ** -(decimals + 1) ? 0 : usd;

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(normalized);
}

export function microUsdToUsd(microUsd: number | null | undefined): number | null {
  return microUsd === null || microUsd === undefined || !Number.isFinite(microUsd)
    ? null
    : microUsd / MICRO_USD_PER_USD;
}
