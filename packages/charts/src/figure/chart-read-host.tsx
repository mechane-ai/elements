import type { ReactNode } from 'react';
import { ReadView } from '../../../feedback/src/read-view.tsx';
import type { ReadState } from '../../../feedback/src/read-view.tsx';
import type { PlotHeight } from '../plot/plot-layout.ts';
import { ChartPlaceholder } from './figure-frame.tsx';

/** Async `ReadState` props accepted natively by named chart components. */
export type ChartReadProps<Data> = {
  readonly read: ReadState<Data>;
  readonly resourceKey?: string | undefined;
  readonly errorTitle?: string | undefined;
  readonly retryLabel?: string | undefined;
};

export type ChartReadHostProps<Data> = {
  readonly title: string;
  readonly locale?: string | undefined;
  readonly description?: string | undefined;
  readonly height?: PlotHeight | undefined;
  readonly hasLegend?: boolean | undefined;
  readonly read: ReadState<Data>;
  readonly resourceKey?: string | undefined;
  readonly errorTitle?: string | undefined;
  readonly retryLabel?: string | undefined;
  readonly placeholder?: ReactNode;
  readonly render: (data: Data) => ReactNode;
};

/**
 * Shared async read host for named charts. Automatically derives `<ChartPlaceholder>` from the chart's own `title`,
 * `height`, and `hasLegend`, respects internal `ChartHeaderOwnerContext`, and delegates pending, failed, and
 * retained-refresh states to `<ReadView>`.
 */
export function ChartReadHost<Data>({
  title,
  locale,
  description,
  height = 'regular',
  hasLegend = false,
  read,
  resourceKey,
  errorTitle,
  retryLabel,
  placeholder,
  render,
}: ChartReadHostProps<Data>): ReactNode {
  const resolvedPlaceholder = placeholder ?? (
    <ChartPlaceholder
      title={title}
      {...(locale !== undefined && { locale })}
      {...(description !== undefined && { description })}
      height={height}
      hasLegend={hasLegend}
    />
  );

  return (
    <ReadView
      label={title}
      read={read}
      placeholder={resolvedPlaceholder}
      {...(resourceKey !== undefined && { resourceKey })}
      {...(errorTitle !== undefined && { errorTitle })}
      {...(retryLabel !== undefined && { retryLabel })}
      render={render}
    />
  );
}
