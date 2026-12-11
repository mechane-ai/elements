import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type {
  AreaChartProps,
  BarChartProps,
  ScatterPlotProps,
  SparklineProps,
  TimeSeriesChartProps,
} from '../packages/charts/src/cartesian/index.ts';
import type { HistogramProps } from '../packages/charts/src/distribution/index.ts';
import type { MatrixProps } from '../packages/charts/src/matrix/index.ts';
import type { CurveChartProps, CurveSeries } from '../packages/charts/src/trend/index.ts';
import { createSurface, isSurface, resolveSurfaceRecord } from '../packages/foundations/src/surface-descriptor.ts';
import type { DocumentSurfaceKind, Surface } from '../packages/foundations/src/surface-descriptor.ts';
import type {
  NavigationLinkProps,
  PageAction,
  PageActionMenuItem,
  PageBody,
  RecordPageProps,
  WorkbenchInspectorSpec,
  WorkbenchPageProps,
  WorkspaceTab,
} from '../packages/layout/src/index.ts';
import type { BreadcrumbLinkProps, SkipLinkProps } from '../packages/navigation/src/index.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

// ============================================================================
// Compile-time contract checks (enforced by `pnpm run typecheck`)
// ============================================================================

// 1. Tabs: controlled `selectedId` REQUIRES `onSelect`; local tabs forbid `href`.
const sampleReadingSurface = {} as Surface<'reading', void>;
const sampleChartSurface = {} as Surface<'chart', void>;

const validControlledWorkspaceTabs: PageBody<void, DocumentSurfaceKind, 'overview' | 'latency'> = {
  kind: 'tabs',
  label: 'Views',
  selectedId: 'overview',
  onSelect: () => undefined,
  tabs: [
    { id: 'overview', label: 'Overview', body: { kind: 'single', surface: sampleReadingSurface } },
    { id: 'latency', label: 'Latency', body: { kind: 'single', surface: sampleChartSurface } },
  ],
};

const validUncontrolledWorkspaceTabs: PageBody<void, DocumentSurfaceKind, 'overview' | 'latency'> = {
  kind: 'tabs',
  label: 'Views',
  defaultSelectedId: 'latency',
  tabs: [
    { id: 'overview', label: 'Overview', body: { kind: 'single', surface: sampleReadingSurface } },
    { id: 'latency', label: 'Latency', body: { kind: 'single', surface: sampleChartSurface } },
  ],
};

// @ts-expect-error Controlled WorkspacePage tabs with selectedId require onSelect
const invalidInertWorkspaceTabs: PageBody<void, DocumentSurfaceKind, 'overview' | 'latency'> = {
  kind: 'tabs',
  label: 'Views',
  selectedId: 'overview',
  tabs: [
    { id: 'overview', label: 'Overview', body: { kind: 'single', surface: sampleReadingSurface } },
    { id: 'latency', label: 'Latency', body: { kind: 'single', surface: sampleChartSurface } },
  ],
};

const invalidLocalTabHref: WorkspaceTab<void, DocumentSurfaceKind, 'overview'> = {
  id: 'overview',
  label: 'Overview',
  // @ts-expect-error Local WorkspaceTab forbids href; use kind: 'route-tabs' for routed tabs
  href: '/overview',
  body: { kind: 'single', surface: sampleReadingSurface },
};

const validControlledRecordProps: RecordPageProps<void, 'summary' | 'logs'> = {
  title: 'Run 42',
  body: {
    kind: 'tabs',
    label: 'Record tabs',
    selectedId: 'summary',
    onSelect: () => undefined,
    tabs: [
      { id: 'summary', label: 'Summary', body: { kind: 'single', surface: sampleReadingSurface } },
      { id: 'logs', label: 'Logs', body: { kind: 'single', surface: sampleChartSurface } },
    ],
  },
};

// @ts-expect-error Controlled RecordPage tabs with selectedId require onSelect
const invalidInertRecordTabs: PageBody<void, DocumentSurfaceKind, 'summary' | 'logs'> = {
  kind: 'tabs',
  label: 'Record tabs',
  selectedId: 'summary',
  tabs: [
    { id: 'summary', label: 'Summary', body: { kind: 'single', surface: sampleReadingSurface } },
    { id: 'logs', label: 'Logs', body: { kind: 'single', surface: sampleChartSurface } },
  ],
};

// 2. PageAction: `consequence: 'destructive'` requires `confirm`; synchronous actions enforce `SyncVoid`.
const validDestructivePageAction: PageAction<'Delete run'> = {
  kind: 'mutate',
  label: 'Delete run',
  onRun: async () => {},
  consequence: 'destructive',
  confirm: { title: 'Delete run?', description: 'This cannot be undone.' },
};

// @ts-expect-error PageAction mutate with consequence: 'destructive' requires confirm
const invalidDestructivePageAction: PageAction<'Delete run'> = {
  kind: 'mutate',
  label: 'Delete run',
  onRun: async () => {},
  consequence: 'destructive',
};

const invalidAsyncPageAction: PageAction<'Export'> = {
  kind: 'local',
  label: 'Export',
  // @ts-expect-error SyncVoid rejects async callbacks on PageAction kind: 'local'
  onAction: async () => {
    await Promise.resolve();
  },
};

const validMenuItem: PageActionMenuItem<'Export'> = { id: 'export', label: 'Export', onSelect: () => undefined };

// 3. TimeSeries: `onRangeChange` requires `rangeStep`.
const validTimeSeriesRange: TimeSeriesChartProps = {
  title: 'Latency',
  locale: 'en-US',
  series: [],
  timestampUnit: 'seconds',
  timeFormat: { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' },
  valueFormat: { maximumFractionDigits: 1 },
  onRangeChange: () => undefined,
  rangeStep: 60,
};

// @ts-expect-error TimeSeriesChartProps with onRangeChange requires rangeStep
const invalidTimeSeriesMissingStep: TimeSeriesChartProps = {
  title: 'Latency',
  locale: 'en-US',
  series: [],
  timestampUnit: 'seconds',
  timeFormat: { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' },
  valueFormat: { maximumFractionDigits: 1 },
  onRangeChange: () => undefined,
};

// @ts-expect-error AreaChartProps with onRangeChange requires rangeStep
const invalidAreaMissingStep: AreaChartProps = {
  title: 'Throughput',
  locale: 'en-US',
  series: [],
  timestampUnit: 'seconds',
  timeFormat: { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' },
  valueFormat: { maximumFractionDigits: 1 },
  onRangeChange: () => undefined,
};

// 4. Navigation safe control prop locks: NavigationLink, Breadcrumb.Link, SkipLink forbid style/className/render.
const invalidNavigationLinkStyle: NavigationLinkProps = {
  href: '/runs',
  // @ts-expect-error NavigationLink forbids inline style override
  style: { color: 'red' },
};

const invalidNavigationLinkClassName: NavigationLinkProps = {
  href: '/runs',
  // @ts-expect-error NavigationLink forbids className override
  className: 'custom-nav-link',
};

const invalidBreadcrumbLinkStyle: BreadcrumbLinkProps = {
  href: '/runs',
  // @ts-expect-error Breadcrumb.Link forbids inline style override
  style: { color: 'red' },
};

const invalidSkipLinkClassName: SkipLinkProps = {
  href: '#main',
  // @ts-expect-error SkipLink forbids className override
  className: 'custom-skip',
};

// 5. ReadState-native chart props compile cleanly with `read` instead of direct data.
const validReadCurveChart: CurveChartProps = {
  title: 'Training loss',
  locale: 'en-US',
  x: { label: 'Step', format: { maximumFractionDigits: 0 } },
  y: { label: 'Loss', format: { maximumFractionDigits: 3 } },
  read: { status: 'pending' },
};

const validReadLineChart: TimeSeriesChartProps = {
  title: 'Request latency',
  locale: 'en-US',
  timestampUnit: 'seconds',
  timeFormat: { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' },
  valueFormat: { maximumFractionDigits: 1 },
  read: { status: 'pending' },
};

const validReadBarChart: BarChartProps = {
  title: 'Cost by model',
  locale: 'en-US',
  valueFormat: { style: 'currency', currency: 'USD' },
  read: { status: 'pending' },
};

const validReadMatrix: MatrixProps = {
  title: 'Win rate',
  locale: 'en-US',
  valueLabel: 'Win rate',
  valueFormat: { style: 'percent' },
  palette: 'sequential',
  domain: [0, 1],
  read: { status: 'pending' },
};

const validReadHistogram: HistogramProps = {
  title: 'Token length',
  locale: 'en-US',
  value: { label: 'Tokens', format: { maximumFractionDigits: 0 } },
  count: { label: 'Count', format: { maximumFractionDigits: 0 } },
  read: { status: 'pending' },
};

const validReadScatterPlot: ScatterPlotProps = {
  title: 'Cost vs score',
  locale: 'en-US',
  x: { label: 'Cost', format: { maximumFractionDigits: 2 } },
  y: { label: 'Score', format: { maximumFractionDigits: 2 } },
  read: { status: 'pending' },
};

const validReadSparkline: SparklineProps = {
  title: 'CPU usage',
  summary: 'Steady around 40%.',
  unit: '%',
  timestampUnit: 'seconds',
  valueDomain: [0, 100],
  read: { status: 'pending' },
};

const validWorkbenchInspector: WorkbenchInspectorSpec = {
  label: 'Details',
  open: true,
  onOpenChange: () => undefined,
  backLabel: 'Back to runs',
  hideToggle: true,
  body: { kind: 'single', surface: sampleReadingSurface },
};

// @ts-expect-error hideToggle: true requires controlled open and onOpenChange state
const invalidUncontrolledHiddenToggleInspector: WorkbenchInspectorSpec = {
  label: 'Details',
  hideToggle: true,
  body: { kind: 'single', surface: sampleReadingSurface },
};

export type Stage2B3TypeContracts = readonly [
  typeof validControlledWorkspaceTabs,
  typeof validUncontrolledWorkspaceTabs,
  typeof invalidInertWorkspaceTabs,
  typeof invalidLocalTabHref,
  typeof validControlledRecordProps,
  typeof invalidInertRecordTabs,
  typeof validDestructivePageAction,
  typeof invalidDestructivePageAction,
  typeof invalidAsyncPageAction,
  typeof validMenuItem,
  typeof validTimeSeriesRange,
  typeof invalidTimeSeriesMissingStep,
  typeof invalidAreaMissingStep,
  typeof invalidNavigationLinkStyle,
  typeof invalidNavigationLinkClassName,
  typeof invalidBreadcrumbLinkStyle,
  typeof invalidSkipLinkClassName,
  typeof validReadCurveChart,
  typeof validReadLineChart,
  typeof validReadBarChart,
  typeof validReadMatrix,
  typeof validReadHistogram,
  typeof validReadScatterPlot,
  typeof validReadSparkline,
  typeof validWorkbenchInspector,
  typeof invalidUncontrolledHiddenToggleInspector,
  WorkbenchPageProps,
];

const sampleCurveSeries: ReadonlyArray<CurveSeries> = [
  {
    id: 'run-a',
    label: 'Run A',
    points: [
      { x: 0, y: 1.2 },
      { x: 100, y: 0.7 },
      { x: 200, y: 0.4 },
    ],
  },
];

await describe('Stage 2B3 runtime contracts: AppShell, WorkspacePage, WorkbenchPage, and Charts', async () => {
  await test('chartSurface creates an opaque inset Surface registered in the internal WeakMap', async () => {
    const { chartSurface } = await import('../packages/charts/src/figure/chart-surface.tsx');

    const descriptor = chartSurface({
      chart: 'curve',
      title: 'Loss',
      props: {
        locale: 'en-US',
        series: sampleCurveSeries,
        x: { label: 'Step', format: { maximumFractionDigits: 0 } },
        y: { label: 'Loss', format: { maximumFractionDigits: 2 } },
      },
    });

    assert.equal(isSurface(descriptor), true);
    const record = resolveSurfaceRecord(descriptor);

    assert.equal(record.kind, 'chart');
    assert.equal(record.bleed, 'inset');
    assert.equal(record.title, 'Loss');
  });

  await test('AppShell auto-mounts Toaster, propagates ToasterMountedContext to children, and respects hideToaster', async () => {
    const { AppShell } = await import('../packages/layout/src/app-shell.tsx');
    const { useIsToasterMounted } = await import('../packages/foundations/src/toaster-context.tsx');

    let mountedInsideDefaultShell = false;
    let mountedInsideHiddenShell = true;

    function ToasterProbe({ onRead }: { readonly onRead: (mounted: boolean) => void }) {
      onRead(useIsToasterMounted());

      return createElement('div', null, 'probe');
    }

    const singleNav = {
      kind: 'single' as const,
      area: {
        id: 'runs',
        label: 'Runs',
        icon: createElement('span', { 'aria-hidden': true }, 'R'),
        href: '/runs',
        groups: [{ links: [{ id: 'runs', label: 'Runs', href: '/runs', isSelected: true }] }],
      },
    };

    renderToStaticMarkup(
      createElement(AppShell, {
        appName: 'Arena',
        navigation: singleNav,
        children: createElement(ToasterProbe, {
          onRead: (mounted) => {
            mountedInsideDefaultShell = mounted;
          },
        }),
      }),
    );

    assert.equal(
      mountedInsideDefaultShell,
      true,
      'AppShell must provide ToasterMountedContext value={true} around children so nested default Toasters deduplicate',
    );

    renderToStaticMarkup(
      createElement(AppShell, {
        appName: 'Arena',
        navigation: singleNav,
        hideToaster: true,
        children: createElement(ToasterProbe, {
          onRead: (mounted) => {
            mountedInsideHiddenShell = mounted;
          },
        }),
      }),
    );

    assert.equal(
      mountedInsideHiddenShell,
      false,
      'AppShell with hideToaster={true} must leave ToasterMountedContext false so a child Toaster can mount',
    );

    const appShellSource = readFileSync(resolve(REPO_ROOT, 'packages/layout/src/app-shell.tsx'), 'utf8');

    assert.match(appShellSource, /<ToasterMountedContext value=\{hasMountedToaster\}>/);
    assert.match(appShellSource, /\{!hideToaster && !isToasterMountedInAncestor && <Toaster \/>\}/);
  });

  await test('WorkspacePage applies Surface auto-bleed and suppresses sole chart title inside named tabs', async () => {
    const { WorkspacePage } = await import('../packages/layout/src/workspace-page.tsx');
    const { chartSurface } = await import('../packages/charts/src/figure/chart-surface.tsx');

    const fullDescriptor = createSurface<'collection', void>({
      kind: 'collection',
      bleed: 'full',
      render: () => createElement('div', null, 'Full bleed table'),
      renderPlaceholder: () => createElement('div', null, 'Placeholder'),
    });

    const singleFullHtml = renderToStaticMarkup(
      createElement(WorkspacePage<void>, { title: 'Runs', body: { kind: 'single', surface: fullDescriptor } }),
    );

    assert.match(singleFullHtml, /data-mechane-bleed="full"/);

    const curveSurf = chartSurface({
      chart: 'curve',
      title: 'Loss curve',
      props: {
        locale: 'en-US',
        series: sampleCurveSeries,
        x: { label: 'Step', format: { maximumFractionDigits: 0 } },
        y: { label: 'Loss', format: { maximumFractionDigits: 2 } },
      },
    });

    // Outside a tab: visible title renders normally (not sr-only)
    const outsideTabHtml = renderToStaticMarkup(
      createElement(WorkspacePage<void>, { title: 'Training', body: { kind: 'single', surface: curveSurf } }),
    );

    assert.match(outsideTabHtml, /data-mechane-bleed="inset"/);
    assert.match(outsideTabHtml, />Loss curve</);
    assert.doesNotMatch(outsideTabHtml, /<figcaption[^>]*data-mechane-sr-only=""[^>]*>Loss curve/);

    // Sole chart inside a named tab: TabSoleSurfaceContext hides visible duplicate title while keeping accessible label
    const soleTabHtml = renderToStaticMarkup(
      createElement(WorkspacePage<void, 'loss' | 'runs'>, {
        title: 'Training',
        body: {
          kind: 'tabs',
          label: 'Training views',
          defaultSelectedId: 'loss',
          tabs: [
            { id: 'loss', label: 'Loss curve', body: { kind: 'single', surface: curveSurf } },
            { id: 'runs', label: 'Runs', body: { kind: 'single', surface: fullDescriptor } },
          ],
        },
      }),
    );

    assert.match(soleTabHtml, /data-mechane-bleed="inset"/);
    assert.match(soleTabHtml, /data-mechane-sr-only=""[^>]*>Loss curve</);
  });

  await test('ChartFrame suppresses visible duplicate title and outer card border when isHostOwned with report', async () => {
    const { ChartFrame } = await import('../packages/charts/src/chart-frame.tsx');
    const { ChartHeaderOwnerContext } = await import('../packages/foundations/src/tab-sole-surface-context.tsx');

    const hostOwnedReportHtml = renderToStaticMarkup(
      createElement(
        ChartHeaderOwnerContext.Provider,
        { value: { kind: 'host', surfaceId: 'tab-surface', headingId: 'tab-matrix' } },
        createElement(ChartFrame, {
          title: 'Matrix',
          report: {
            meta: createElement('span', null, 'Updated 2m ago'),
            summary: createElement('div', { 'data-test-summary': '' }, '16–4 across 20 games'),
            actions: createElement('button', { type: 'button' }, 'Filter'),
          },
          actions: createElement('span', { 'data-test-status': '' }, 'Live'),
          children: createElement('div', null, 'Grid body'),
        }),
      ),
    );

    assert.match(hostOwnedReportHtml, /data-mechane-chart-header-owner="host"/);
    assert.match(hostOwnedReportHtml, /aria-labelledby="tab-matrix"/);
    assert.match(hostOwnedReportHtml, /data-mechane-sr-only=""[^>]*>Matrix<\/p>/);
    assert.ok(hostOwnedReportHtml.includes('Updated 2m ago'));
    assert.ok(hostOwnedReportHtml.includes('16–4 across 20 games'));
    assert.ok(hostOwnedReportHtml.includes('>Filter</button>'));
    assert.ok(hostOwnedReportHtml.includes('data-test-status=""'));

    const standaloneReportHtml = renderToStaticMarkup(
      createElement(ChartFrame, {
        title: 'Matrix',
        report: {
          meta: createElement('span', null, 'Updated 2m ago'),
          summary: createElement('div', null, '16–4 across 20 games'),
        },
        children: createElement('div', null, 'Grid body'),
      }),
    );

    assert.match(standaloneReportHtml, /data-mechane-chart-header-owner="self"/);
    assert.doesNotMatch(standaloneReportHtml, /data-mechane-sr-only=""/);

    // Captioned report chart outside a tab keeps its bordered report card and visible ChartHeading
    const { CaptionScope } = await import('../packages/charts/src/figure/caption-scope.tsx');
    const captionedReportHtml = renderToStaticMarkup(
      createElement(CaptionScope, {
        children: createElement(ChartFrame, {
          title: 'Matrix',
          report: {
            meta: createElement('span', null, 'Updated 2m ago'),
            summary: createElement('div', null, '16–4 across 20 games'),
          },
          children: createElement('div', null, 'Grid body'),
        }),
      }),
    );

    assert.match(captionedReportHtml, /data-mechane-chart-header-owner="self"/);
    assert.doesNotMatch(captionedReportHtml, /data-mechane-sr-only=""/);
    assert.ok(captionedReportHtml.includes('>Matrix</p>'));
    assert.ok(captionedReportHtml.includes('16–4 across 20 games'));
  });

  await test('WorkbenchPage defaults inspector to closed, renders close/back button when open, and restores focus', async () => {
    const { WorkbenchPage, workbenchSurface } = await import('../packages/layout/src/workbench.tsx');
    const { readingSurface } = await import('../packages/layout/src/surfaces.tsx');

    const primarySurface = readingSurface({ sections: [{ body: 'Main pane' }] });
    const inspectorSurface = readingSurface({ sections: [{ body: 'Run 42 details' }] });

    const closedHtml = renderToStaticMarkup(
      createElement(WorkbenchPage<void>, {
        title: 'Runs workbench',
        body: {
          kind: 'single',
          surface: workbenchSurface({
            surface: primarySurface,
            inspector: {
              label: 'Inspector',
              backLabel: 'Back to runs',
              body: { kind: 'single', surface: inspectorSurface },
            },
          }),
        },
      }),
    );

    assert.match(closedHtml, /data-mechane-inspector-toggle=""/);
    assert.doesNotMatch(closedHtml, /data-mechane-inspector="open"/);

    const openHtml = renderToStaticMarkup(
      createElement(WorkbenchPage<void>, {
        title: 'Runs workbench',
        body: {
          kind: 'single',
          surface: workbenchSurface({
            surface: primarySurface,
            inspector: {
              label: 'Inspector',
              defaultOpen: true,
              backLabel: 'Back to runs',
              body: { kind: 'single', surface: inspectorSurface },
            },
          }),
        },
      }),
    );

    assert.match(openHtml, /data-mechane-inspector="open"/);
    assert.match(openHtml, /data-mechane-inspector-header=""/);
    assert.match(openHtml, /data-mechane-inspector-close=""/);
    assert.match(openHtml, /Back to runs/);
    assert.match(openHtml, /Run 42 details/);

    // Verify focus capture and restoration on close in workbench.tsx
    const workbenchSource = readFileSync(resolve(REPO_ROOT, 'packages/layout/src/workbench.tsx'), 'utf8');

    assert.match(workbenchSource, /invokerRef\.current = active/);
    assert.match(workbenchSource, /if \(wasOpen && !isInspectorOpen\)/);
    assert.match(workbenchSource, /target\?\.focus\(\)/);
  });

  await test('WorkbenchPage hides the built-in toggle row when inspector hideToggle is true while keeping controlled rail open/close', async () => {
    const { WorkbenchPage, workbenchSurface } = await import('../packages/layout/src/workbench.tsx');
    const { readingSurface } = await import('../packages/layout/src/surfaces.tsx');

    const primarySurface = readingSurface({ sections: [{ body: 'Main pane' }] });
    const inspectorSurface = readingSurface({ sections: [{ body: 'Run 42 details' }] });

    const renderControlled = (open: boolean) =>
      renderToStaticMarkup(
        createElement(WorkbenchPage<void>, {
          title: 'Runs workbench',
          body: {
            kind: 'single',
            surface: workbenchSurface({
              surface: primarySurface,
              inspector: {
                label: 'Inspector',
                open,
                onOpenChange: () => undefined,
                hideToggle: true,
                body: { kind: 'single', surface: inspectorSurface },
              },
            }),
          },
        }),
      );

    const closedHtml = renderControlled(false);
    assert.doesNotMatch(closedHtml, /data-mechane-inspector-toggle=""/);
    assert.doesNotMatch(closedHtml, /data-mechane-inspector="open"/);

    const openHtml = renderControlled(true);
    assert.doesNotMatch(openHtml, /data-mechane-inspector-toggle=""/);
    assert.match(openHtml, /data-mechane-inspector="open"/);
    assert.match(openHtml, /data-mechane-inspector-header=""/);
    assert.match(openHtml, /data-mechane-inspector-close=""/);
    assert.match(openHtml, /Run 42 details/);

    // Page toolbar action keys stay stable when a toggle action's label flips, keeping the focused button mounted
    // for WorkbenchSurfaceHost invoker capture and focus restoration.
    const { renderCanonicalPageActions } = await import('../packages/layout/src/page-host.tsx');
    const closedToolbar = renderCanonicalPageActions({
      actions: [{ kind: 'local', label: 'Inspect run', onAction: () => undefined }],
    }) as { readonly props: { readonly children: ReadonlyArray<unknown> } };
    const openToolbar = renderCanonicalPageActions({
      actions: [{ kind: 'local', label: 'Close inspector', onAction: () => undefined }],
    }) as { readonly props: { readonly children: ReadonlyArray<unknown> } };
    const closedActionNodes = closedToolbar.props.children[1] as ReadonlyArray<{ readonly key: string | null }>;
    const openActionNodes = openToolbar.props.children[1] as ReadonlyArray<{ readonly key: string | null }>;

    assert.equal(closedActionNodes[0]?.key, openActionNodes[0]?.key);
  });

  await test('CurveChart native read prop handles pending placeholder, failed retry, retained refresh, and ready states', async () => {
    const { CurveChart } = await import('../packages/charts/src/trend/curve-chart.tsx');

    const baseProps = {
      title: 'Training loss',
      locale: 'en-US',
      x: { label: 'Step', format: { maximumFractionDigits: 0 } },
      y: { label: 'Loss', format: { maximumFractionDigits: 2 } },
    } as const;

    const pendingHtml = renderToStaticMarkup(createElement(CurveChart, { ...baseProps, read: { status: 'pending' } }));

    assert.match(pendingHtml, /data-mechane-read-state="cold"/);
    assert.match(pendingHtml, /aria-busy="true"/);

    const failedRetryableHtml = renderToStaticMarkup(
      createElement(CurveChart, {
        ...baseProps,
        read: { status: 'failed', message: 'Metrics service offline', onRetry: () => undefined },
      }),
    );

    assert.match(failedRetryableHtml, /data-mechane-read-state="failed"/);
    assert.match(failedRetryableHtml, /Metrics service offline/);
    assert.match(failedRetryableHtml, />Retry</);

    const failedForbiddenHtml = renderToStaticMarkup(
      createElement(CurveChart, {
        ...baseProps,
        read: { status: 'failed', kind: 'forbidden', message: 'Access denied to metrics', onRetry: () => undefined },
      }),
    );

    assert.match(failedForbiddenHtml, /Access denied to metrics/);
    assert.doesNotMatch(failedForbiddenHtml, />Retry</);

    const readyHtml = renderToStaticMarkup(
      createElement(CurveChart, { ...baseProps, read: { status: 'ready', data: sampleCurveSeries } }),
    );

    assert.match(readyHtml, /data-mechane-read-state="ready"/);
    assert.match(readyHtml, /<svg/);

    const retainedHtml = renderToStaticMarkup(
      createElement(CurveChart, { ...baseProps, read: { status: 'pending', data: sampleCurveSeries } }),
    );

    assert.match(retainedHtml, /data-mechane-read-state="retained"/);
    assert.match(retainedHtml, /<svg/);
  });
});
