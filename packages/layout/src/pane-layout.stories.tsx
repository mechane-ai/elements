import type { Meta, StoryObj } from '@storybook/react-vite';
import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { ChartLink, chartSurface } from '../../charts/src/index.ts';
import type { ChartRangeValue } from '../../charts/src/index.ts';
import { viewportSurface } from '../../content/src/index.ts';
import { Muted, Text } from '../../core/src/index.ts';
import { themeProps } from '../../foundations/src/theme.tsx';
import { colors, spacing, typography } from '../../foundations/src/tokens.stylex.ts';
import { PaneLayout, paneLayoutSurface } from './pane-layout.tsx';
import type { PaneLayoutNode, PaneLeafNode, PaneSize } from './pane-layout.tsx';
import { WorkbenchPage } from './workbench.tsx';

const meta = {
  title: 'Layout/PaneLayout',
  component: PaneLayout,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Compare measured views in resizable splits or fixed proportions. On narrow screens one tab bar gives access to all panes while mounted views retain their state.',
      },
    },
  },
} satisfies Meta<typeof PaneLayout>;
export default meta;
type Story = StoryObj;

const styles = stylex.create({
  stage: { height: 520, minWidth: 0, minHeight: 0 },
  narrow: { width: 360, maxWidth: '100%' },
  view: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minWidth: 0,
    minHeight: 0,
    height: '100%',
    backgroundColor: colors.canvas,
    color: colors.ink,
    fontFamily: typography.fontFamily,
    fontVariantNumeric: 'tabular-nums',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(12,minmax(0,1fr))',
    gap: spacing.xs,
    width: '75%',
    maxWidth: 480,
  },
  tile: (level: number) => ({ backgroundColor: colors.focus, aspectRatio: '1', opacity: level }),
});
const primary: PaneLeafNode = { kind: 'pane', id: 'source', title: 'Source', keepMounted: true };
const replica: PaneLeafNode = { kind: 'pane', id: 'replica', title: 'Replica', keepMounted: true };
const viewers = {
  kind: 'split',
  id: 'views',
  direction: 'horizontal',
  weights: [3, 2],
  children: [primary, replica],
} as const;
const tabs = {
  kind: 'tabs',
  id: 'metrics',
  label: 'Metrics',
  panes: [
    { kind: 'pane', id: 'latency', title: 'Latency' },
    { kind: 'pane', id: 'load', title: 'Load', keepMounted: true },
  ],
} as const;
const nested = {
  kind: 'split',
  id: 'comparison',
  direction: 'horizontal',
  children: [primary, { kind: 'split', id: 'secondary', direction: 'vertical', children: [replica, tabs] }],
} as const;

function View({
  size,
  title,
  step = 0,
}: {
  readonly size: PaneSize;
  readonly title: string;
  readonly step?: number;
}): ReactNode {
  return (
    <div {...stylex.props(styles.view)}>
      <Text>{title}</Text>
      <div aria-hidden {...stylex.props(styles.grid)}>
        {Array.from({ length: 48 }, (_, i) => (
          <div key={i} {...stylex.props(styles.tile(0.08 + ((i * 7 + Math.round(step)) % 13) / 16))} />
        ))}
      </div>
      <Muted>
        {Math.round(size.width)} × {Math.round(size.height)} px
      </Muted>
    </div>
  );
}

function Example({
  layout,
  narrow = false,
  dark = false,
}: {
  readonly layout: PaneLayoutNode;
  readonly narrow?: boolean;
  readonly dark?: boolean;
}): ReactNode {
  return (
    <div {...(dark ? themeProps.dark : {})}>
      <div {...stylex.props(styles.stage, narrow && styles.narrow)}>
        <PaneLayout
          label="Service comparison"
          layout={layout}
          paneHeader="minimal"
          renderPane={(pane, { size }) => <View size={size} title={pane.title} />}
        />
      </div>
    </div>
  );
}
export const Resizable: Story = { render: () => <Example layout={viewers} /> };
export const FixedVertical: Story = {
  render: () => <Example layout={{ ...viewers, direction: 'vertical', resizable: false }} />,
};
export const NestedTabs: Story = { render: () => <Example layout={nested} /> };
export const Narrow: Story = { render: () => <Example narrow layout={nested} /> };
export const Dark: Story = { render: () => <Example dark layout={nested} /> };
export const Invalid: Story = { render: () => <Example layout={{ ...viewers, children: [primary, primary] }} /> };

const analysis = {
  kind: 'split',
  id: 'analysis',
  direction: 'vertical',
  weights: [2, 3],
  children: [
    viewers,
    {
      kind: 'split',
      id: 'signals',
      direction: 'horizontal',
      children: [
        { kind: 'pane', id: 'queue', title: 'Queue depth' },
        { kind: 'pane', id: 'trace', title: 'Replication' },
      ],
    },
  ],
} as const;

function Workbench({ state = 'ready' }: { readonly state?: 'ready' | 'pending' | 'empty' | 'failed' }): ReactNode {
  const [cursorX, setCursor] = useState<number | null>(7.5);
  const [range, setRange] = useState<ChartRangeValue | null>([4, 9]);
  const [step, setStep] = useState(6);
  const [span, setSpan] = useState<string | null>(null);
  const domain = [0, 20] as const;
  const format = { maximumFractionDigits: 1 };
  const surface = paneLayoutSurface({
    label: 'Replication monitor',
    layout: analysis,
    panes: {
      source: viewportSurface({
        label: 'Source',
        render: (_, size) => <View size={size} title={`Source · ${step} s`} step={step} />,
      }),
      replica: viewportSurface({
        label: 'Replica',
        render: (_, size) => <View size={size} title={`Replica · ${step} s`} step={Math.max(0, step - 2)} />,
      }),
      queue: chartSurface({
        chart: 'curve',
        title: 'Queue depth',
        props: {
          locale: 'en-US',
          height: 'compact',
          x: { label: 'Elapsed (s)', format, domain },
          y: { label: 'Requests', format },
          series:
            state === 'empty'
              ? []
              : [
                  {
                    id: 'pending',
                    label: 'Waiting',
                    points: [4, 7, 10, 12, 10, 6, 4, 9, 5, 3, 2].map((y, i) => ({ x: i * 2, y })),
                  },
                ],
          cursorX,
          onCursorChange: setCursor,
          selectedRange: range,
          onRangeChange: setRange,
          rangeStep: 1,
          onPointActivate: (_id, _index, x) => setStep(x),
        },
      }),
      trace: chartSurface({
        chart: 'trace-timeline',
        title: 'Replication',
        props: {
          locale: 'en-US',
          domain,
          offsetFormat: format,
          isMinimapVisible: false,
          lanes: [
            { id: 'source', label: 'Source' },
            { id: 'replica', label: 'Replica' },
          ],
          spans:
            state === 'empty'
              ? []
              : [
                  { id: 'batch', laneId: 'source', label: 'Read batch', start: 1, end: 5 },
                  { id: 'sync', laneId: 'replica', label: 'Copy records', start: 5, end: 12 },
                  { id: 'commit', laneId: 'replica', label: 'Commit', start: 14, end: 18 },
                ],
          selectedSpanId: span,
          onSelectedChange: setSpan,
          onClearSelection: () => setSpan(null),
          onSpanActivate: (record) => setStep(record.start),
        },
      }),
    },
  });
  return (
    <ChartLink cursorX={cursorX} onCursorChange={setCursor} selectedRange={range} onRangeChange={setRange}>
      <WorkbenchPage
        title="Replication monitor"
        body={{ kind: 'single', surface }}
        read={
          state === 'pending'
            ? { status: 'pending', resourceKey: 'replication' }
            : state === 'failed'
              ? { status: 'failed', message: 'Metrics unavailable', resourceKey: 'replication' }
              : { status: 'ready', data: undefined, resourceKey: 'replication' }
        }
      />
    </ChartLink>
  );
}

export const SynchronizedMultiPaneAnalyticalWorkbench: Story = { render: () => <Workbench /> };
export const Pending: Story = { render: () => <Workbench state="pending" /> };
export const Empty: Story = { render: () => <Workbench state="empty" /> };
export const Failed: Story = { render: () => <Workbench state="failed" /> };
