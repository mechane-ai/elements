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
import { Histogram } from '../distribution/histogram.tsx';
import type { HistogramProps } from '../distribution/histogram.tsx';
import { FlowDiagram } from '../graph/flow-diagram.tsx';
import type { FlowDiagramProps } from '../graph/flow-diagram.tsx';
import type { HeatmapScale } from '../matrix/heatmap-scale.ts';
import type { MatrixAxisItem, MatrixCellContext } from '../matrix/matrix-types.ts';
import { Matrix } from '../matrix/matrix.tsx';
import type { MatrixData } from '../matrix/matrix.tsx';
import { StreamTimeline } from '../timeline/stream-timeline.tsx';
import type { StreamTimelineProps } from '../timeline/stream-timeline.tsx';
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
  | { readonly chart: 'matrix'; readonly spec: MatrixSurfaceSpec<ParentData> };

/**
 * Creates a closed inset `Surface<'chart', ParentData>` for any named mechane chart. Never accepts arbitrary React
 * nodes; automatically renders a geometry-matched `<ChartPlaceholder>` while data is pending.
 */
export function chartSurface<ParentData = unknown>(input: ChartSurfaceInput<ParentData>): Surface<'chart', ParentData> {
  if (input.chart === 'matrix') {
    return matrixSurface(input.spec);
  }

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
    renderPlaceholder: () => <ChartPlaceholder title={input.title} height="regular" />,
  });
}
