import { transformSync } from '@swc/core';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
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
import { chartSurface } from '../packages/charts/src/figure/chart-surface.ts';
import type { MatrixProps } from '../packages/charts/src/matrix/index.ts';
import type { CurveChartProps, CurveSeries } from '../packages/charts/src/trend/index.ts';
import { createSurfaceDescriptor, isSurfaceDescriptor } from '../packages/foundations/src/surface-descriptor.ts';
import type {
  NavigationLinkProps,
  PageAction,
  PageActionMenuItem,
  RecordPageViewBody,
  WorkbenchInspector,
  WorkbenchPageProps,
  WorkspaceBody,
  WorkspaceTab,
} from '../packages/layout/src/index.ts';
import type { BreadcrumbLinkProps, SkipLinkProps } from '../packages/navigation/src/index.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

// ============================================================================
// Compile-time contract checks (enforced by `pnpm run typecheck`)
// ============================================================================

// 1. Tabs: controlled `selectedId` REQUIRES `onSelect` (or `onSelectTab`); local tabs forbid `href`.
const validControlledWorkspaceTabs: WorkspaceBody<'overview' | 'latency'> = {
  kind: 'tabs',
  label: 'Views',
  selectedId: 'overview',
  onSelect: () => undefined,
  tabs: [
    { id: 'overview', label: 'Overview', content: { kind: 'single', surface: 'Overview body' } },
    { id: 'latency', label: 'Latency', content: chartSurface('Latency chart') },
  ],
};

const validUncontrolledWorkspaceTabs: WorkspaceBody<'overview' | 'latency'> = {
  kind: 'tabs',
  label: 'Views',
  defaultSelectedId: 'latency',
  tabs: [
    { id: 'overview', label: 'Overview', content: { kind: 'single', surface: 'Overview body' } },
    { id: 'latency', label: 'Latency', content: { kind: 'single', surface: 'Latency body' } },
  ],
};

// @ts-expect-error Controlled WorkspacePage tabs with selectedId require onSelect
const invalidInertWorkspaceTabs: WorkspaceBody<'overview' | 'latency'> = {
  kind: 'tabs',
  label: 'Views',
  selectedId: 'overview',
  tabs: [
    { id: 'overview', label: 'Overview', content: { kind: 'single', surface: 'Overview body' } },
    { id: 'latency', label: 'Latency', content: { kind: 'single', surface: 'Latency body' } },
  ],
};

const invalidLocalTabHref: WorkspaceTab<'overview'> = {
  id: 'overview',
  label: 'Overview',
  // @ts-expect-error Local WorkspaceTab forbids href; use kind: 'route-tabs' for routed tabs
  href: '/overview',
  content: { kind: 'single', surface: 'Overview body' },
};

const validControlledRecordTabs: RecordPageViewBody<'summary' | 'logs'> = {
  kind: 'tabs',
  label: 'Record tabs',
  selectedId: 'summary',
  onSelect: () => undefined,
  items: [
    { id: 'summary', label: 'Summary', content: 'Summary body' },
    { id: 'logs', label: 'Logs', content: chartSurface('Logs chart') },
  ],
};

// @ts-expect-error Controlled RecordPage.View tabs with selectedId require onSelect
const invalidInertRecordTabs: RecordPageViewBody<'summary' | 'logs'> = {
  kind: 'tabs',
  label: 'Record tabs',
  selectedId: 'summary',
  items: [
    { id: 'summary', label: 'Summary', content: 'Summary body' },
    { id: 'logs', label: 'Logs', content: 'Logs body' },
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
  kind: 'action',
  label: 'Export',
  // @ts-expect-error SyncVoid rejects async callbacks on PageAction kind: 'action'
  onAction: async () => {
    await Promise.resolve();
  },
};

const invalidAsyncMenuItem: PageActionMenuItem<'Export'> = {
  id: 'export',
  label: 'Export',
  // @ts-expect-error SyncVoid rejects async callbacks on PageActionMenuItem
  onSelect: async () => {
    await Promise.resolve();
  },
};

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

const validWorkbenchInspector: WorkbenchInspector = {
  selectedId: 'run-42',
  onClose: () => undefined,
  backLabel: 'Back to runs',
  content: 'Details',
};

export type Stage2B3TypeContracts = readonly [
  typeof validControlledWorkspaceTabs,
  typeof validUncontrolledWorkspaceTabs,
  typeof invalidInertWorkspaceTabs,
  typeof invalidLocalTabHref,
  typeof validControlledRecordTabs,
  typeof invalidInertRecordTabs,
  typeof validDestructivePageAction,
  typeof invalidDestructivePageAction,
  typeof invalidAsyncPageAction,
  typeof invalidAsyncMenuItem,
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
  WorkbenchPageProps,
];

// ============================================================================
// Lightweight SWC + StyleX test loader for genuine React SSR runtime checks
// ============================================================================

const loaderHook = registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.tsx') || url.endsWith('.stylex.ts')) {
      const filename = fileURLToPath(url);
      const source = readFileSync(filename, 'utf8');
      const { code } = transformSync(source, {
        filename,
        jsc: {
          parser: { syntax: 'typescript', tsx: url.endsWith('.tsx') },
          transform: { react: { runtime: 'automatic' } },
          target: 'es2024',
        },
        module: { type: 'es6' },
      });

      return { format: 'module', source: code, shortCircuit: true };
    }

    if (url.includes('@stylexjs/stylex')) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export function create(obj) { return obj; }
          export function defineVars(obj) { return obj; }
          export function defineConsts(obj) { return obj; }
          export function createTheme(_vars, obj) { return obj; }
          export function props() { return {}; }
          export function keyframes() { return ''; }
          export function defaultMarker() { return {}; }
          export const when = {
            ancestor: (s) => s,
            descendant: (s) => s,
            siblingBefore: (s) => s,
            siblingAfter: (s) => s,
            anySibling: (s) => s,
          };
        `,
      };
    }

    return nextLoad(url, context);
  },
});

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
  await test('chartSurface creates a branded inset SurfaceDescriptor', () => {
    const descriptor = chartSurface(createElement('div', null, 'chart'), { title: 'Loss' });

    assert.equal(isSurfaceDescriptor(descriptor), true);
    assert.equal(descriptor.kind, 'chart');
    assert.equal(descriptor.bleed, 'inset');
    assert.equal(descriptor.title, 'Loss');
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

    renderToStaticMarkup(
      createElement(AppShell, {
        sidebar: createElement('div', null, 'Nav'),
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
        sidebar: createElement('div', null, 'Nav'),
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
    assert.match(appShellSource, /<\/ToasterMountedContext>\s*\{!hideToaster && <Toaster \/>\}/);
  });

  await test('WorkspacePage applies SurfaceDescriptor auto-bleed and suppresses sole chart title inside named tabs', async () => {
    const { WorkspacePage } = await import('../packages/layout/src/workspace-page.tsx');
    const { CurveChart } = await import('../packages/charts/src/trend/curve-chart.tsx');
    const { ChartGrid } = await import('../packages/charts/src/chart-grid.tsx');

    const fullDescriptor = createSurfaceDescriptor({
      kind: 'collection',
      bleed: 'full',
      node: createElement('div', null, 'Full bleed table'),
    });

    const singleFullHtml = renderToStaticMarkup(
      createElement(WorkspacePage, { title: 'Runs', body: { kind: 'single', surface: fullDescriptor } }),
    );

    assert.match(singleFullHtml, /data-mechane-bleed="full"/);

    const curveElement = createElement(CurveChart, {
      title: 'Loss curve',
      locale: 'en-US',
      series: sampleCurveSeries,
      x: { label: 'Step', format: { maximumFractionDigits: 0 } },
      y: { label: 'Loss', format: { maximumFractionDigits: 2 } },
    });

    // Outside a tab: visible title renders normally (not sr-only)
    const outsideTabHtml = renderToStaticMarkup(
      createElement(WorkspacePage, {
        title: 'Training',
        body: { kind: 'single', surface: chartSurface(curveElement) },
      }),
    );

    assert.match(outsideTabHtml, /data-mechane-bleed="inset"/);
    assert.match(outsideTabHtml, />Loss curve</);
    assert.doesNotMatch(outsideTabHtml, /<figcaption[^>]*data-mechane-sr-only=""[^>]*>Loss curve/);

    // Sole chart inside a named tab: TabSoleSurfaceContext hides visible duplicate title while keeping accessible label
    const soleTabHtml = renderToStaticMarkup(
      createElement(WorkspacePage, {
        title: 'Training',
        body: {
          kind: 'tabs',
          label: 'Training views',
          defaultSelectedId: 'loss',
          tabs: [
            { id: 'loss', label: 'Loss curve', content: chartSurface(curveElement) },
            { id: 'runs', label: 'Runs', content: fullDescriptor },
          ],
        },
      }),
    );

    assert.match(soleTabHtml, /data-mechane-bleed="inset"/);
    assert.match(soleTabHtml, /data-mechane-sr-only=""[^>]*>Loss curve</);

    // Chart inside ChartGrid inside a named tab: ChartGrid resets TabSoleSurfaceContext so panel titles remain visible
    const gridTabHtml = renderToStaticMarkup(
      createElement(WorkspacePage, {
        title: 'Training',
        body: {
          kind: 'tabs',
          label: 'Training views',
          defaultSelectedId: 'compare',
          tabs: [
            { id: 'compare', label: 'Compare', content: chartSurface(createElement(ChartGrid, null, curveElement)) },
            { id: 'runs', label: 'Runs', content: fullDescriptor },
          ],
        },
      }),
    );

    assert.doesNotMatch(gridTabHtml, /data-mechane-sr-only=""[^>]*>Loss curve</);
  });

  await test('WorkbenchPage renders compact inspector Back button and wires focus restoration on close', async () => {
    const { WorkbenchPage } = await import('../packages/layout/src/workbench.tsx');

    const html = renderToStaticMarkup(
      createElement(WorkbenchPage, {
        title: 'Runs workbench',
        inspector: {
          selectedId: 'run-42',
          onClose: () => undefined,
          backLabel: 'Back to runs',
          content: createElement('div', null, 'Run 42 details'),
        },
        children: createElement('button', { type: 'button' }, 'Inspect run 42'),
      }),
    );

    assert.match(html, /data-mechane-inspector-selected="run-42"/);
    assert.match(html, /data-mechane-inspector-header=""/);
    assert.match(html, /data-mechane-inspector-back=""/);
    assert.match(html, /Back to runs/);
    assert.match(html, /Run 42 details/);

    // Verify bare ReactNode backwards-compatible overload renders without a Back header
    const bareHtml = renderToStaticMarkup(
      createElement(WorkbenchPage, {
        title: 'Runs workbench',
        inspector: createElement('div', null, 'Simple inspector'),
        children: createElement('div', null, 'Main pane'),
      }),
    );

    assert.match(bareHtml, /Simple inspector/);
    assert.doesNotMatch(bareHtml, /data-mechane-inspector-back=""/);

    // Verify focus capture and restoration on close in workbench.tsx
    const workbenchSource = readFileSync(resolve(REPO_ROOT, 'packages/layout/src/workbench.tsx'), 'utf8');

    assert.match(workbenchSource, /onFocusCapture/);
    assert.match(workbenchSource, /invokerRef\.current = active/);
    assert.match(workbenchSource, /if \(wasOpen && !hasInspector\)/);
    assert.match(workbenchSource, /invoker\.focus\(\)/);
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

loaderHook.deregister();
