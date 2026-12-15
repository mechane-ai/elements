import type { ReactNode } from 'react';
import type { ItemAction } from '../../../foundations/src/action.ts';
import { resolveValue } from '../../../foundations/src/page-types.ts';
import type { Value } from '../../../foundations/src/page-types.ts';
import { createSurface } from '../../../foundations/src/surface-descriptor.ts';
import type { Surface } from '../../../foundations/src/surface-descriptor.ts';
import { BarChart } from '../cartesian/bar-chart.tsx';
import type { BarChartProps } from '../cartesian/bar-chart.tsx';
import { BreakdownBar } from '../cartesian/breakdown-bar.tsx';
import type { BreakdownBarProps } from '../cartesian/breakdown-bar.tsx';
import { BridgeChart } from '../cartesian/bridge-chart.tsx';
import type { BridgeChartProps } from '../cartesian/bridge-chart.tsx';
import { ScatterPlot } from '../cartesian/scatter-plot.tsx';
import type { ScatterPlotProps } from '../cartesian/scatter-plot.tsx';
import { AreaChart, LineChart } from '../cartesian/time-series.tsx';
import type { AreaChartProps, TimeSeriesChartProps } from '../cartesian/time-series.tsx';
import type { ChartReport } from '../chart-frame.tsx';
import { Histogram } from '../distribution/histogram.tsx';
import type { HistogramProps } from '../distribution/histogram.tsx';
import { FlowDiagram } from '../graph/flow-diagram.tsx';
import type { FlowDiagramProps } from '../graph/flow-diagram.tsx';
import type { HeatmapScale } from '../matrix/heatmap-scale.ts';
import type { MatrixAxisItem, MatrixCellContext } from '../matrix/matrix-types.ts';
import { Matrix } from '../matrix/matrix.tsx';
import type { MatrixData } from '../matrix/matrix.tsx';
import { StatusMatrix } from '../matrix/status-matrix.tsx';
import type {
  StatusMatrixCell,
  StatusMatrixDensity,
  StatusMatrixOutcome,
  StatusMatrixProps,
  StatusMatrixSection,
} from '../matrix/status-matrix.tsx';
import { StreamTimeline } from '../timeline/stream-timeline.tsx';
import type { StreamTimelineProps } from '../timeline/stream-timeline.tsx';
import { TraceTimeline } from '../timeline/trace-timeline.tsx';
import type { TraceTimelineProps } from '../timeline/trace-timeline.tsx';
import { Waterfall } from '../timeline/waterfall.tsx';
import type { WaterfallProps } from '../timeline/waterfall.tsx';
import { CurveChart } from '../trend/curve-chart.tsx';
import type { CurveChartProps } from '../trend/curve-chart.tsx';
import type { ValueFormat } from './figure-format.ts';
import { ChartPlaceholder } from './figure-frame.tsx';
import type { FigureProps } from './figure-props.ts';

/** Distributive `Omit` that preserves discriminated unions (`data` XOR `read`, etc.) across every branch. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export type MatrixSurfaceSpec<ParentData = void> = DistributiveOmit<FigureProps, 'locale'> &
  HeatmapScale & {
    readonly locale?: string | undefined;
    readonly data: Value<ParentData, MatrixData>;
    readonly valueLabel: string;
    readonly valueFormat: ValueFormat;
    readonly variant?: 'values' | 'strip' | undefined;
    readonly cellValues?: 'auto' | 'shown' | 'hidden' | undefined;
    readonly cellAction?: ItemAction<MatrixCellContext> | undefined;
    readonly rowAction?: ItemAction<MatrixAxisItem> | undefined;
    readonly columnAction?: ItemAction<MatrixAxisItem> | undefined;
  };

/**
 * Creates an inset opaque `Surface<'chart', ParentData>` rendering a `Matrix` with automatic `cellValues="auto"`,
 * unconditional chart framing, first-class cell/axis navigation, and zero manual placeholders.
 */
export function matrixSurface<ParentData = unknown>(spec: MatrixSurfaceSpec<ParentData>): Surface<'chart', ParentData> {
  const locale = spec.locale ?? 'en-US';

  return createSurface({
    kind: 'chart',
    bleed: 'inset',
    title: spec.title,
    render: (parentData): ReactNode => {
      const matrixData = resolveValue(spec.data, parentData);

      return (
        <Matrix
          title={spec.title}
          locale={locale}
          description={spec.description}
          report={spec.report}
          actions={spec.actions}
          source={spec.source}
          coverage={spec.coverage}
          transforms={spec.transforms}
          emptyLabel={spec.emptyLabel}
          rows={matrixData.rows}
          columns={matrixData.columns}
          cells={matrixData.cells}
          domain={spec.domain}
          palette={spec.palette}
          valueLabel={spec.valueLabel}
          valueFormat={spec.valueFormat}
          variant={spec.variant}
          cellValues={spec.cellValues ?? 'auto'}
          {...(spec.cellAction !== undefined && { cellAction: spec.cellAction })}
          {...(spec.rowAction !== undefined && { rowAction: spec.rowAction })}
          {...(spec.columnAction !== undefined && { columnAction: spec.columnAction })}
        />
      );
    },
    renderPlaceholder: () => (
      <ChartPlaceholder title={spec.title} locale={locale} description={spec.description} height="regular" />
    ),
  });
}

export type StatusMatrixSurfaceSpec<ParentData = unknown> = {
  readonly title: Value<ParentData, string>;
  readonly description?: Value<ParentData, ReactNode> | undefined;
  readonly report?: Value<ParentData, ChartReport | undefined> | undefined;
  readonly locale?: string | undefined;
  readonly headerStatus?: Value<ParentData, ReactNode> | undefined;
  readonly footerLegend?: Value<ParentData, boolean | undefined> | undefined;
  readonly density?: Value<ParentData, StatusMatrixDensity | undefined> | undefined;
  readonly sections: Value<ParentData, readonly StatusMatrixSection[]>;
  readonly cells: Value<ParentData, readonly StatusMatrixCell[]>;
  readonly outcomes?: Value<ParentData, Readonly<Record<string, StatusMatrixOutcome>> | undefined> | undefined;
  readonly emptyLabel?: Value<ParentData, string | undefined> | undefined;
  readonly selected?: Value<ParentData, string | null | undefined> | undefined;
  readonly onSelectedChange?: StatusMatrixProps['onSelectedChange'];
};

/**
 * Creates an inset opaque `Surface<'chart', ParentData>` wrapping `<StatusMatrix />` with full report, density,
 * section, outcome, and selection typing plus a geometry-matched `<ChartPlaceholder>` while pending.
 */
export function statusMatrixSurface<ParentData = unknown>(
  spec: StatusMatrixSurfaceSpec<ParentData>,
): Surface<'chart', ParentData> {
  const locale = spec.locale ?? 'en-US';
  const staticTitle = typeof spec.title === 'string' ? spec.title : undefined;
  const staticDescription = typeof spec.description === 'string' ? spec.description : undefined;

  return createSurface({
    kind: 'chart',
    bleed: 'inset',
    ...(staticTitle !== undefined && { title: staticTitle }),
    render: (parentData): ReactNode => {
      const title = resolveValue(spec.title, parentData);
      const description = spec.description !== undefined ? resolveValue(spec.description, parentData) : undefined;
      const report = spec.report !== undefined ? resolveValue(spec.report, parentData) : undefined;
      const headerStatus = spec.headerStatus !== undefined ? resolveValue(spec.headerStatus, parentData) : undefined;
      const footerLegend = spec.footerLegend !== undefined ? resolveValue(spec.footerLegend, parentData) : undefined;
      const density = spec.density !== undefined ? resolveValue(spec.density, parentData) : undefined;
      const sections = resolveValue(spec.sections, parentData);
      const cells = resolveValue(spec.cells, parentData);
      const outcomes = spec.outcomes !== undefined ? resolveValue(spec.outcomes, parentData) : undefined;
      const emptyLabel = spec.emptyLabel !== undefined ? resolveValue(spec.emptyLabel, parentData) : undefined;
      const selected = spec.selected !== undefined ? resolveValue(spec.selected, parentData) : undefined;

      return (
        <StatusMatrix
          title={title}
          locale={locale}
          sections={sections}
          cells={cells}
          {...(description !== undefined && { description })}
          {...(report !== undefined && { report })}
          {...(headerStatus !== undefined && { headerStatus })}
          {...(footerLegend !== undefined && { footerLegend })}
          {...(density !== undefined && { density })}
          {...(outcomes !== undefined && { outcomes })}
          {...(emptyLabel !== undefined && { emptyLabel })}
          {...(selected !== undefined && { selected })}
          {...(spec.onSelectedChange !== undefined && { onSelectedChange: spec.onSelectedChange })}
        />
      );
    },
    renderPlaceholder: () => (
      <ChartPlaceholder
        title={staticTitle ?? 'Status matrix'}
        locale={locale}
        {...(staticDescription !== undefined && { description: staticDescription })}
        height="regular"
      />
    ),
  });
}

export type ChartSurfaceInput<ParentData = void> =
  | {
      readonly chart: 'curve';
      readonly title: string;
      readonly props: Value<ParentData, DistributiveOmit<CurveChartProps, 'title'>>;
    }
  | {
      readonly chart: 'bar';
      readonly title: string;
      readonly props: Value<ParentData, DistributiveOmit<BarChartProps, 'title'>>;
    }
  | {
      readonly chart: 'line';
      readonly title: string;
      readonly props: Value<ParentData, DistributiveOmit<TimeSeriesChartProps, 'title'>>;
    }
  | {
      readonly chart: 'area';
      readonly title: string;
      readonly props: Value<ParentData, DistributiveOmit<AreaChartProps, 'title'>>;
    }
  | {
      readonly chart: 'scatter';
      readonly title: string;
      readonly props: Value<ParentData, DistributiveOmit<ScatterPlotProps, 'title'>>;
    }
  | {
      readonly chart: 'histogram';
      readonly title: string;
      readonly props: Value<ParentData, DistributiveOmit<HistogramProps, 'title'>>;
    }
  | {
      readonly chart: 'breakdown';
      readonly title: string;
      readonly props: Value<ParentData, DistributiveOmit<BreakdownBarProps, 'title'>>;
    }
  | {
      readonly chart: 'bridge';
      readonly title: string;
      readonly props: Value<ParentData, DistributiveOmit<BridgeChartProps, 'title'>>;
    }
  | {
      readonly chart: 'trace-timeline';
      readonly title: string;
      readonly props: Value<ParentData, DistributiveOmit<TraceTimelineProps, 'title'>>;
    }
  | {
      readonly chart: 'waterfall';
      readonly title: string;
      readonly props: Value<ParentData, DistributiveOmit<WaterfallProps, 'title'>>;
    }
  | {
      readonly chart: 'flow';
      readonly title: string;
      readonly props: Value<ParentData, DistributiveOmit<FlowDiagramProps, 'title'>>;
    }
  | {
      readonly chart: 'stream-timeline';
      readonly title: string;
      readonly props: Value<ParentData, DistributiveOmit<StreamTimelineProps, 'label'>>;
    }
  | { readonly chart: 'matrix'; readonly spec: MatrixSurfaceSpec<ParentData> }
  | { readonly chart: 'status-matrix'; readonly spec: StatusMatrixSurfaceSpec<ParentData> };

/**
 * Creates a closed inset `Surface<'chart', ParentData>` for any named mechane chart. Never accepts arbitrary React
 * nodes; automatically renders a geometry-matched `<ChartPlaceholder>` while data is pending.
 */
export function chartSurface<ParentData = unknown>(input: ChartSurfaceInput<ParentData>): Surface<'chart', ParentData> {
  if (input.chart === 'matrix') {
    return matrixSurface(input.spec);
  }

  if (input.chart === 'status-matrix') {
    return statusMatrixSurface(input.spec);
  }

  // A props factory requires authorized data. Use the named chart's defaults until that data arrives.
  const staticProps = typeof input.props === 'function' ? undefined : input.props;
  const compact = input.chart === 'bar' || input.chart === 'line' || input.chart === 'area';
  const height = staticProps && 'height' in staticProps ? staticProps.height : undefined;
  const description = staticProps && 'description' in staticProps ? staticProps.description : undefined;
  const labels = staticProps && 'labels' in staticProps ? staticProps.labels : undefined;
  const hasLegend = compact || (input.chart === 'curve' && (labels ?? 'legend') === 'legend');

  return createSurface({
    kind: 'chart',
    bleed: 'inset',
    title: input.title,
    render: (parentData): ReactNode => {
      switch (input.chart) {
        case 'curve': {
          const props = resolveValue(input.props, parentData);

          return <CurveChart {...(props as CurveChartProps)} title={input.title} />;
        }
        case 'bar': {
          const props = resolveValue(input.props, parentData);

          return <BarChart {...(props as BarChartProps)} title={input.title} />;
        }
        case 'line': {
          const props = resolveValue(input.props, parentData);

          return <LineChart {...(props as TimeSeriesChartProps)} title={input.title} />;
        }
        case 'area': {
          const props = resolveValue(input.props, parentData);

          return <AreaChart {...(props as AreaChartProps)} title={input.title} />;
        }
        case 'scatter': {
          const props = resolveValue(input.props, parentData);

          return <ScatterPlot {...(props as ScatterPlotProps)} title={input.title} />;
        }
        case 'histogram': {
          const props = resolveValue(input.props, parentData);

          return <Histogram {...(props as HistogramProps)} title={input.title} />;
        }
        case 'breakdown': {
          const props = resolveValue(input.props, parentData);

          return <BreakdownBar {...(props as BreakdownBarProps)} title={input.title} />;
        }
        case 'bridge': {
          const props = resolveValue(input.props, parentData);

          return <BridgeChart {...(props as BridgeChartProps)} title={input.title} />;
        }
        case 'trace-timeline': {
          const props = resolveValue(input.props, parentData);
          return <TraceTimeline {...props} title={input.title} />;
        }
        case 'waterfall': {
          const props = resolveValue(input.props, parentData);

          return <Waterfall {...(props as WaterfallProps)} title={input.title} />;
        }
        case 'flow': {
          const props = resolveValue(input.props, parentData);

          return <FlowDiagram {...(props as FlowDiagramProps)} title={input.title} />;
        }
        case 'stream-timeline': {
          const props = resolveValue(input.props, parentData);

          return <StreamTimeline {...(props as StreamTimelineProps)} label={input.title} />;
        }
      }
    },
    renderPlaceholder: () => (
      <ChartPlaceholder
        title={input.title}
        description={description}
        height={height ?? (compact ? 'compact' : 'regular')}
        hasLegend={hasLegend}
      />
    ),
  });
}
