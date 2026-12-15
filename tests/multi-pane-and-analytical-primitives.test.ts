import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { createElement as h, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChartLink, chartSurface, useChartLinkControl } from '../packages/charts/src/index.ts';
import type { ChartRangeValue, ChartLinkControl } from '../packages/charts/src/index.ts';
import { TraceTimeline } from '../packages/charts/src/timeline/index.ts';
import { CurveChart, locateNearestCurvePoint } from '../packages/charts/src/trend/index.ts';
import {
  PaneLayout,
  collectPaneLeaves,
  normalizePaneWeights,
  paneLayoutSurface,
  validatePaneLayout,
  WorkbenchPage,
  workbenchSurface,
  readingSurface,
  sectionsSurface,
} from '../packages/layout/src/index.ts';
import type {
  PaneLeafNode,
  PaneLayoutNode,
  PaneSplitNode,
  PaneSurfaceKind,
  DocumentSurfaceKind,
} from '../packages/layout/src/index.ts';
import { verifyMechaneDocument } from '../packages/verify/src/index.ts';

const leaf = (id: string): PaneLeafNode => ({ kind: 'pane', id, title: id, keepMounted: true });
const tabs = { kind: 'tabs', id: 'views', label: 'Views', panes: [leaf('b'), leaf('c')] } as const;
const split: PaneSplitNode = { kind: 'split', id: 'root', direction: 'horizontal', children: [leaf('a'), tabs] };
const curve = {
  locale: 'en-US',
  x: { label: 'Step', format: {}, domain: [0, 10] },
  y: { label: 'Value', format: {}, domain: [0, 10] },
  series: [
    {
      id: 'low',
      label: 'Low',
      points: [
        { x: 0, y: 1 },
        { x: 5, y: 2 },
        { x: 10, y: 3 },
      ],
    },
    {
      id: 'high',
      label: 'High',
      points: [
        { x: 0, y: 7 },
        { x: 5, y: 8 },
        { x: 10, y: 9 },
      ],
    },
  ],
} as const;
const trace = {
  locale: 'en-US',
  offsetFormat: {},
  domain: [0, 10],
  lanes: [
    { id: 'read', label: 'Read' },
    { id: 'write', label: 'Write' },
  ],
  spans: [
    { id: 'a', label: 'Prepare', laneId: 'read', start: 1, end: 2 },
    { id: 'b', label: 'Insert', laneId: 'write', start: 1.5, end: 2.5 },
    { id: 'c', label: 'Check', laneId: 'read', start: 6, end: 7 },
    { id: 'd', label: 'Commit', laneId: 'write', start: 6.5, end: 7.5 },
  ],
} as const;

// @ts-expect-error A pane cannot contain another composite.
const nested: PaneSurfaceKind = 'panes';
// @ts-expect-error Workbench composition does not extend document descriptors.
const documentKind: DocumentSurfaceKind = 'panes';
// @ts-expect-error Only leaves may be tab panels.
const tabWithSplit: PaneLayoutNode = { ...tabs, panes: [split] };
void [nested, documentKind, tabWithSplit];

test('weights preserve ratios, fall back together and never overflow', () => {
  assert.deepEqual(normalizePaneWeights(2, [1, 3]), [25, 75]);
  for (let count = 1; count <= 8; count++) {
    for (const weights of [undefined, Array.from({ length: count }, (_, i) => i + 1)]) {
      const percentages = normalizePaneWeights(count, weights);
      assert.equal(percentages.length, count);
      assert.ok(percentages.every((n) => Number.isFinite(n) && n > 0));
      assert.equal(
        percentages.reduce((sum, n) => sum + n, 0),
        100,
      );
    }
  }
  for (const weights of [
    undefined,
    [1],
    [0, 1],
    [-1, 1],
    [NaN, 1],
    [Infinity, 1],
    [Number.MAX_VALUE, Number.MAX_VALUE],
  ]) {
    assert.deepEqual(normalizePaneWeights(2, weights), [50, 50]);
    if (weights && weights[0] !== Number.MAX_VALUE) assert.ok(validatePaneLayout({ ...split, weights }));
  }
});

test('layout validation counts all nodes, including inactive tabs, from depth one', () => {
  const deep: PaneSplitNode = { ...split, id: 'outer', direction: 'vertical', children: [split, leaf('d')] };
  assert.equal(validatePaneLayout(deep), undefined);
  assert.deepEqual(
    collectPaneLeaves(deep).map((p) => p.id),
    ['a', 'b', 'c', 'd'],
  );
  const eight = Array.from({ length: 8 }, (_, index) => leaf(String(index)));
  assert.equal(validatePaneLayout({ ...tabs, panes: eight }), undefined);
  const invalid: PaneLayoutNode[] = [
    { ...split, id: 'deep', children: [deep, leaf('e')] },
    { ...tabs, panes: [...eight, leaf('9')] },
    { ...split, children: [leaf('views'), tabs] },
    leaf(' '),
    { ...tabs, panes: [] },
    { ...split, children: [] },
    { ...split, children: [leaf('one')] },
  ];
  for (const layout of invalid) {
    assert.ok(validatePaneLayout(layout));
    assert.match(
      renderToStaticMarkup(h(PaneLayout, { layout, label: 'Views', renderPane: () => assert.fail() })),
      /role="alert"/,
    );
  }
});

test('the surface factory rejects missing, forged and composite panes before mount', () => {
  const reading = readingSurface({ sections: [{ body: 'Sample' }] });
  for (const surface of [
    undefined,
    {},
    workbenchSurface({ surface: reading }),
    sectionsSurface({ sections: [reading, reading] }),
    paneLayoutSurface({ label: 'Inner', layout: leaf('inner'), panes: { inner: reading } }),
  ]) {
    assert.throws(
      () => paneLayoutSurface({ label: 'Outer', layout: leaf('a'), panes: { a: surface as never } }),
      TypeError,
    );
  }
  assert.throws(() => paneLayoutSurface({ label: 'Invalid', layout: { ...tabs, panes: [] }, panes: {} }), RangeError);
});

test('sample activation measures both axes and breaks ties by highlight, context and series order', () => {
  const locate = { px: 5, py: 8, xPosition: (n: number) => n, yPosition: (n: number) => n };
  assert.deepEqual(locateNearestCurvePoint({ ...locate, series: curve.series, highlighted: 'low' }), {
    seriesId: 'high',
    pointIndex: 1,
    x: 5,
    y: 8,
  });
  const series = [
    { ...curve.series[1], id: 'base', isContext: true },
    curve.series[1],
    { ...curve.series[1], id: 'last' },
  ];
  assert.equal(locateNearestCurvePoint({ ...locate, series })?.seriesId, 'high');
  assert.equal(locateNearestCurvePoint({ ...locate, series, highlighted: 'base' })?.seriesId, 'base');
  assert.equal(
    locateNearestCurvePoint({
      ...locate,
      series: [
        {
          ...series[1]!,
          points: [
            { x: 0, y: 8 },
            { x: 4, y: null },
          ],
        },
      ],
    })?.pointIndex,
    1,
  );
});

test('oversized plots report their limits before constructing marks', () => {
  const series = Array.from({ length: 13 }, (_, i) => ({ ...curve.series[0], id: String(i) }));
  const points = Array.from({ length: 2001 }, (_, x) => ({ x, y: 1 }));
  const lanes = Array.from({ length: 25 }, (_, i) => ({ id: String(i), label: String(i) }));
  const spans = points.map(({ x }) => ({ ...trace.spans[0], id: String(x) }));
  assert.match(renderToStaticMarkup(h(CurveChart, { ...curve, title: 'Samples', series })), /12 series/);
  assert.match(
    renderToStaticMarkup(h(CurveChart, { ...curve, title: 'Samples', series: [{ ...series[0]!, points }] })),
    /2000 points/,
  );
  const markers = Array.from({ length: 9 }, (_, x) => ({ x, label: String(x) }));
  const references = markers.map(({ label, x }) => ({ id: label, label, y: x }));
  assert.match(renderToStaticMarkup(h(CurveChart, { ...curve, title: 'Samples', markers })), /8 markers/);
  assert.match(renderToStaticMarkup(h(CurveChart, { ...curve, title: 'Samples', references })), /8 reference lines/);
  assert.match(renderToStaticMarkup(h(TraceTimeline, { ...trace, title: 'Trace', lanes })), /24 lanes/);
  assert.match(renderToStaticMarkup(h(TraceTimeline, { ...trace, title: 'Trace', spans })), /2000 spans/);
});

function dom(context: TestContext) {
  const { JSDOM } = require('jsdom') as {
    JSDOM: new (markup: string, options: { pretendToBeVisual: boolean }) => { window: Window & typeof globalThis };
  };
  const { window: win } = new JSDOM('<main></main>', { pretendToBeVisual: true });
  const observers = new Map<Element, (width: number, height: number) => void>();
  class Observer {
    targets = new Set<Element>();
    callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
    }
    observe(target: Element) {
      this.targets.add(target);
      observers.set(target, (width, height) =>
        this.callback([{ target, contentRect: new win.DOMRect(0, 0, width, height) } as ResizeObserverEntry], this),
      );
    }
    unobserve(target: Element) {
      this.targets.delete(target);
      observers.delete(target);
    }
    disconnect() {
      for (const target of this.targets) this.unobserve(target);
    }
  }
  win.Element.prototype.getAnimations = () => [];
  win.ResizeObserver = Observer;
  const keys = [
    'window',
    'DOMRect',
    'document',
    'Node',
    'Element',
    'HTMLElement',
    'HTMLFieldSetElement',
    'HTMLButtonElement',
    'HTMLInputElement',
    'HTMLAnchorElement',
    'SVGElement',
    'MutationObserver',
    'ResizeObserver',
    'Event',
    'KeyboardEvent',
    'MouseEvent',
    'PointerEvent',
    'FocusEvent',
    'getComputedStyle',
    'requestAnimationFrame',
    'cancelAnimationFrame',
  ] as const;
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  for (const key of keys)
    Object.defineProperty(globalThis, key, { value: win[key], configurable: true, writable: true });
  const container = win.document.querySelector('main')!;
  const root = createRoot(container);
  context.after(async () => {
    flushSync(() => root.unmount());
    await new Promise((resolve) => setTimeout(resolve, 0));
    win.close();
    for (const key of keys) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  const get = (selector: string) => {
    const element = container.querySelector<HTMLElement>(selector);
    assert.ok(element, selector);
    return element;
  };
  const fire = (el: Element, event: Event) =>
    flushSync(() => {
      el.dispatchEvent(event);
    });
  const key = (el: Element, keyName: string, shiftKey = false) => {
    for (const type of ['keydown', 'keyup'])
      fire(el, new win.KeyboardEvent(type, { key: keyName, shiftKey, bubbles: true, cancelable: true }));
  };
  const pointer = (el: Element, type: string, clientX: number, clientY: number, shiftKey = false) =>
    fire(
      el,
      new win.PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        pointerType: 'mouse',
        button: 0,
        buttons: type === 'pointerup' ? 0 : 1,
        clientX,
        clientY,
        shiftKey,
      }),
    );
  const resize = (el: Element, width: number, height: number) =>
    flushSync(() => {
      const callback = observers.get(el);
      assert.ok(callback);
      callback(width, height);
    });
  return { get, container, key, pointer, resize, render: (node: ReactNode) => flushSync(() => root.render(node)) };
}

test('tab switching and auto collapse preserve mounted DOM, active measurements and sibling state', async (context) => {
  const { get, container, render, key, resize } = dom(context);
  const changes: string[] = [];
  const weights: number[][] = [];
  const measurements: unknown[] = [];
  render(
    h(PaneLayout, {
      layout: split,
      label: 'Inspect',
      onActiveTabChange: (group, id) => changes.push(group + id),
      onPaneResize: (id, size) => measurements.push([id, size]),
      onSplitWeightsChange: (_, sizes) => weights.push([...sizes]),
      renderPane: (pane, { size, isActive }) =>
        h('input', { 'aria-label': pane.id, 'title': isActive ? String(size.width) : 'hidden' }),
    }),
  );
  const a = get('input[aria-label=a]');
  const b = get('input[aria-label=b]');
  const c = get('input[aria-label=c]');
  assert.ok(c.closest('[hidden]'));
  resize(b.parentElement!, 400, 200);
  assert.equal(b.title, '400');
  assert.deepEqual(measurements, [['b', { width: 400, height: 200 }]]);
  key(get('[role=tab][aria-selected=true]'), 'End');
  assert.equal(b.title, 'hidden');
  assert.deepEqual(changes, ['viewsc']);
  assert.equal(c.closest('[hidden]'), null);
  assert.equal(get('input[aria-label=a]'), a);
  await Promise.resolve();
  const separator = get('[role=separator]');
  assert.equal(separator.getAttribute('aria-orientation'), 'vertical');
  key(separator, 'ArrowRight');
  assert.equal(
    weights[0]?.reduce((sum, n) => sum + n, 0),
    100,
  );
  const layout = get('[data-mechane-pane-layout]');
  resize(layout, 360, 320);
  const compactTabs = container.querySelectorAll('[role=tab]');
  assert.equal(compactTabs.length, 3);
  for (const tab of compactTabs) {
    const panel = container.ownerDocument.getElementById(tab.getAttribute('aria-controls')!);
    assert.equal(panel?.getAttribute('role'), 'tabpanel');
    assert.equal(panel?.getAttribute('aria-labelledby'), tab.id);
    assert.ok(panel?.querySelector('input')?.getAttribute('aria-label') === tab.textContent);
  }
  key(get('[role=tab][aria-selected=true]'), 'End');
  assert.equal(changes.at(-1), '__compact__c');
  assert.equal(c.closest('[hidden]'), null);
  assert.ok(a.closest('[hidden]'));
  resize(layout, 900, 320);
  assert.equal(get('input[aria-label=b]'), b);
  assert.equal(get('input[aria-label=c]'), c);
  assert.equal(c.closest('[hidden]'), null);
});

test('fixed and resizable panes preserve chart headings and placeholders in both workbench hosts', (context) => {
  const { container } = dom(context);
  const surface = paneLayoutSurface({
    label: 'Measurements',
    layout: { ...split, direction: 'vertical', resizable: false, children: [leaf('a'), leaf('b')] },
    panes: {
      a: chartSurface({ chart: 'curve', title: 'Samples', props: curve }),
      b: chartSurface({ chart: 'trace-timeline', title: 'Trace', props: trace }),
    },
  });
  for (const primary of [surface, workbenchSurface({ surface })]) {
    for (const status of ['ready', 'pending'] as const) {
      container.innerHTML = renderToStaticMarkup(
        h(WorkbenchPage<void>, {
          title: 'Analysis',
          read: status === 'ready' ? { status, data: undefined, resourceKey: 'id' } : { status, resourceKey: 'id' },
          body: {
            kind: 'tabs',
            label: 'Reports',
            tabs: [
              { id: 'first', label: 'First', body: { kind: 'single', surface: primary } },
              {
                id: 'second',
                label: 'Second',
                body: { kind: 'single', surface: workbenchSurface({ surface: readingSurface({ sections: [] }) }) },
              },
            ],
          },
        }),
      );
      assert.equal(container.querySelectorAll('[data-mechane-surface-owner=pane]').length, 2);
      assert.ok(container.querySelector('[data-mechane-split=vertical]'));
      if (status === 'ready')
        assert.equal(container.querySelectorAll('[data-mechane-chart-header-owner=self]').length, 2);
      else
        assert.equal(
          container.querySelectorAll('[data-mechane-surface-owner=pane] > * [aria-hidden=true][inert]').length,
          2,
        );
      assert.deepEqual(verifyMechaneDocument(container).violations, []);
    }
  }
});

function plotBox(plot: HTMLElement) {
  const clip = plot.querySelector('clipPath rect')!;
  const left = Number(clip.getAttribute('x'));
  const top = Number(clip.getAttribute('y'));
  const width = Number(clip.getAttribute('width'));
  const height = Number(clip.getAttribute('height'));
  const svg = plot.querySelector('svg')!;
  const bounds = new DOMRect(0, 0, Number(svg.getAttribute('width')), Number(svg.getAttribute('height')));
  plot.getBoundingClientRect = () => bounds;
  plot.parentElement!.getBoundingClientRect = () => bounds;
  return {
    x: (value: number) => left + (width * value) / 10,
    y: (value: number) => top + height * (1 - value / 10),
    left,
    width,
    top,
    height,
  };
}

test('the cursor stays between observations without emitting changes and activation returns the actual sample', (context) => {
  const { render, get, key, pointer, container } = dom(context);
  const activated: unknown[] = [];
  const cursors: unknown[] = [];
  const show = (cursorX: number | null) =>
    render(
      h(CurveChart, {
        ...curve,
        title: 'Samples',
        cursorX,
        highlighted: 'low',
        selectedRange: [2, 6],
        onCursorChange: (value, details) => cursors.push([value, details.reason]),
        onPointActivate: (...args) => activated.push(args),
      }),
    );
  show(3);
  const plot = get('[data-slot=chart-plot]');
  const { x, y, width } = plotBox(plot);
  assert.ok(Math.abs(Number(get('[data-mechane-cursor-x] line').getAttribute('x1')) - x(3)) < 1e-6);
  assert.equal(Number(get('[data-mechane-selected-range]').getAttribute('width')).toFixed(4), (width * 0.4).toFixed(4));
  assert.equal(plot.querySelectorAll('circle').length, 2);
  show(11);
  assert.equal(container.querySelector('[data-mechane-cursor-x]'), null);
  show(4);
  assert.deepEqual(cursors, []);
  pointer(plot, 'pointermove', x(5), y(8));
  pointer(plot, 'pointerleave', x(5), y(8));
  assert.deepEqual(cursors, [
    [5, 'item-hover'],
    [null, 'item-hover'],
  ]);
  pointer(plot, 'pointerdown', x(5), y(8));
  pointer(plot, 'pointerup', x(5), y(8));
  pointer(plot, 'click', x(5), y(8));
  key(plot, 'Enter');
  assert.deepEqual(activated.slice(), [
    ['high', 1, 5, 8],
    ['low', 1, 5, 2],
  ]);
  render(h(CurveChart, { ...curve, title: 'Samples', onPointActivate: (...args) => activated.push(args) }));
  pointer(plot, 'pointermove', x(10), y(3));
  key(plot, ' ');
  assert.deepEqual(activated.at(-1), ['low', 2, 10, 3]);
});

test('linked siblings share keyboard and pointer cursors, editable ranges and host controls without selecting spans', async (context) => {
  const { render, get, key, pointer, container } = dom(context);
  const activated: unknown[] = [];
  const controls: ChartLinkControl[] = [];
  const ranges: unknown[] = [];
  function Host() {
    const link = useChartLinkControl();
    if (link) controls.push(link);
    return null;
  }
  render(
    h(ChartLink, {
      defaultCursorX: 2,
      onRangeChange: (value, details) => ranges.push([value, details.reason]),
      children: [
        h(Host, { key: 0 }),
        h(CurveChart, {
          ...curve,
          title: 'Samples',
          key: 1,
          rangeStep: 1,
          onPointActivate: (...args) => activated.push(args),
        }),
        h(TraceTimeline, {
          ...trace,
          title: 'Trace',
          key: 2,
          isMinimapVisible: false,
          onSelectedChange: () => assert.fail(),
        }),
      ],
    }),
  );
  const [samples, timeline] = container.querySelectorAll<HTMLElement>('[data-slot=chart-plot]');
  assert.ok(samples && timeline);
  const box = plotBox(samples);
  const time = plotBox(timeline);
  const bothAt = (x: number) =>
    assert.deepEqual(
      Array.from(container.querySelectorAll('[data-mechane-cursor-x]'), (node) =>
        Number(Number(node.getAttribute('data-mechane-cursor-x')).toFixed(6)),
      ),
      [x, x],
    );
  bothAt(2);
  key(samples, 'End');
  bothAt(10);
  pointer(timeline, 'pointermove', time.x(5), time.top + 5);
  await new Promise((resolve) => setImmediate(resolve));
  bothAt(5);
  key(timeline, 'Home');
  bothAt(1);
  flushSync(() => {
    controls.at(-1)!.setCursorX(3);
    controls.at(-1)!.setSelectedRange([2, 5]);
  });
  bothAt(3);
  assert.deepEqual(ranges, [[[2, 5], 'imperative']]);
  const range = get('[data-span-id=selected]');
  assert.ok(timeline.querySelector('[data-mechane-selected-range]'));
  key(range, 'ArrowRight');
  key(range, 'ArrowRight', true);
  assert.deepEqual(controls.at(-1)?.selectedRange, [3, 7]);
  key(range, 'Delete');
  assert.equal(controls.at(-1)?.selectedRange, null);
  const track = get('[data-slot=chart-range-track]');
  track.getBoundingClientRect = () => new DOMRect(box.left, 0, box.width, box.height);
  pointer(samples, 'pointerdown', box.x(2.2), box.y(3));
  pointer(samples, 'pointermove', box.x(6.8), box.y(4));
  pointer(samples, 'pointerup', box.x(6.8), box.y(4));
  pointer(samples, 'click', box.x(6.8), box.y(4));
  assert.deepEqual(activated, []);
  assert.deepEqual(ranges.at(-1), [[2, 7], 'drag']);
  const clear = Array.from(container.querySelectorAll('button')).find((button) => button.textContent === 'Clear range');
  assert.ok(clear);
  flushSync(() => clear.click());
  assert.equal(controls.at(-1)?.selectedRange, null);
  assert.equal(timeline.querySelector('[data-mechane-selected-range]'), null);
});

test('timeline navigation follows rows and time, selects once and activates both callbacks', (context) => {
  const { render, get, key, pointer, container } = dom(context);
  const selections: string[] = [];
  const activations: string[] = [];
  const cursor: number[] = [];
  function Selected() {
    const [selected, setSelected] = useState<string | null>(null);
    const [range, setRange] = useState<ChartRangeValue | null>([0, 6]);
    return h(TraceTimeline, {
      ...trace,
      title: 'Trace',
      selected: 'a',
      selectedSpanId: selected,
      isMinimapVisible: false,
      selectedRange: range,
      onRangeChange: setRange,
      onClearSelection: () => setSelected(null),
      onCursorChange: (n, details) => {
        if (details.reason === 'list-navigation' && n !== null) cursor.push(n);
      },
      onSpanActivate: (span) => activations.push(span.id),
      onActivateSpan: (span) => activations.push('legacy-' + span.id),
      onSelectedChange: (id) => {
        selections.push(id);
        setSelected(id);
      },
    });
  }
  render(h(Selected));
  const plot = get('[data-slot=chart-plot]');
  const { x, top } = plotBox(plot);
  const bar = '[aria-label="Selected span actions"]';
  assert.equal(container.querySelector(bar), null);
  for (const direction of ['Home', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'End']) key(plot, direction);
  assert.deepEqual(cursor, [1, 1.5, 6.5, 6, 1, 6.5]);
  key(plot, 'Enter');
  key(plot, ' ');
  assert.deepEqual(selections, ['d']);
  assert.deepEqual(activations, ['d', 'legacy-d', 'd', 'legacy-d']);
  assert.ok(get(bar).textContent?.includes('Commit'));
  const inspect = Array.from(get(bar).querySelectorAll('button')).find(
    (button) => button.textContent === 'Inspect span',
  );
  assert.ok(inspect);
  flushSync(() => inspect.click());
  assert.deepEqual(activations.slice(4), ['d', 'legacy-d']);
  key(plot, 'Escape');
  assert.equal(container.querySelector(bar), null);
  assert.ok(get('[data-mechane-selected-range]'));
  key(plot, 'Escape');
  assert.equal(container.querySelector('[data-mechane-selected-range]'), null);
  pointer(plot, 'pointerdown', x(1.5), top + 18);
  pointer(plot, 'pointerup', x(1.5), top + 18);
  pointer(plot, 'click', x(1.5), top + 18);
  assert.deepEqual(selections, ['d', 'a']);
  pointer(plot, 'dblclick', x(1.5), top + 18);
  assert.deepEqual(activations.slice(-2), ['a', 'legacy-a']);
  pointer(plot, 'dblclick', x(9), top + 18);
  assert.equal(activations.length, 8);
  render(h(TraceTimeline, { ...trace, title: 'Legacy', selected: 'c' }));
  assert.ok(get(bar).textContent?.includes('Check'));
});

test('brushing empty lanes uses the visible domain and leaves ordinary zoomed drags for panning', (context) => {
  const { render, get, key, pointer } = dom(context);
  const ranges: unknown[] = [];
  const pans: unknown[] = [];
  const show = (visibleRange: ChartRangeValue) =>
    render(
      h(TraceTimeline, {
        ...trace,
        title: 'Trace',
        visibleRange,
        selectedRange: [0, 5],
        isMinimapVisible: false,
        onRangeChange: (r, d) => ranges.push([r?.map((n) => Number(n.toFixed(6))) ?? null, d.reason]),
        onVisibleRangeChange: (r) => pans.push(r),
      }),
    );
  show([0, 10]);
  const plot = get('[data-slot=chart-plot]');
  const { x, top, width } = plotBox(plot);
  function drag(shift = false) {
    pointer(plot, 'pointerdown', x(8), top + 2, shift);
    pointer(plot, 'pointermove', x(4), top + 2, shift);
    pointer(plot, 'pointerup', x(4), top + 2, shift);
  }
  drag();
  assert.deepEqual(ranges, [[[4, 8], 'drag']]);
  show([3, 7]);
  assert.equal(Number(get('[data-mechane-selected-range]').getAttribute('width')), width / 2);
  drag();
  assert.equal(pans.length, 1);
  drag(true);
  assert.deepEqual(ranges.at(-1), [[4.6, 6.2], 'drag']);
  key(plot, 'End');
  key(plot, 'Escape');
  assert.deepEqual(ranges.at(-1), [null, 'clear-press']);
});

test('controlled tabs wait for their owner and auto mode responds to threshold changes', (context) => {
  const { render, get, key, resize } = dom(context);
  const changes: string[][] = [];
  const show = (active: string, threshold: number) =>
    render(
      h(PaneLayout, {
        layout: split,
        label: 'Inspector',
        collapseWidthPx: threshold,
        activeTabs: { views: active, __compact__: 'b' },
        onActiveTabChange: (group, pane) => changes.push([group, pane]),
        renderPane: (pane) => pane.title,
      }),
    );
  show('b', 600);
  const layout = get('[data-mechane-pane-layout]');
  resize(layout, 640, 400);
  const selected = () => get('[role=tab][aria-selected=true]').textContent;
  key(get('[role=tab][aria-selected=true]'), 'End');
  assert.deepEqual(changes, [['views', 'c']]);
  assert.equal(selected(), 'b');
  show('c', 600);
  assert.equal(selected(), 'c');
  show('c', 720);
  assert.equal(layout.dataset['mechanePaneLayout'], 'compact');
  assert.equal(selected(), 'b');
  show('c', 640);
  assert.equal(layout.dataset['mechanePaneLayout'], 'split');
  assert.equal(selected(), 'c');
});

test('controlled axis updates stay silent, allow local overrides and mirror read-only windows', (context) => {
  const { render, container, pointer, get } = dom(context);
  const changes: unknown[] = [];
  const show = (cursorX: number | null) =>
    render(
      h(ChartLink, {
        cursorX,
        selectedRange: [2, 5],
        onCursorChange: (x, details) => changes.push([x === null ? null : Math.round(x), details.reason]),
        children: [
          h(CurveChart, { ...curve, title: 'Series', key: 'curve', cursorX: 3 }),
          h(TraceTimeline, { ...trace, title: 'Rows', key: 'trace', isMinimapVisible: false }),
        ],
      }),
    );
  show(7.5);
  assert.equal(container.querySelectorAll('[data-mechane-selected-range]').length, 2);
  assert.equal(container.querySelector('[data-slot=chart-range-track]'), null);
  assert.ok(!container.textContent?.includes('Clear range'));
  const timeline = container.querySelectorAll<HTMLElement>('[data-slot=chart-plot]')[1]!;
  const { x, top } = plotBox(timeline);
  const cursor = () => timeline.querySelector('[data-mechane-cursor-x]');
  assert.ok(Math.abs(Number(cursor()?.getAttribute('x1')) - x(7.5)) < 1e-6);
  show(4);
  assert.deepEqual(changes, []);
  pointer(timeline, 'pointermove', x(6), top + 2);
  pointer(timeline, 'pointerout', x(6), top + 2);
  assert.deepEqual(changes, [
    [6, 'item-hover'],
    [null, 'item-hover'],
  ]);
  assert.equal(cursor()?.getAttribute('data-mechane-cursor-x'), '4');
  show(null);
  assert.equal(cursor(), null);
  assert.equal(get('[data-mechane-cursor-x]').getAttribute('data-mechane-cursor-x'), '3');
});

test('direct curve range controls emit requests and preserve the supplied window until updated', (context) => {
  const { render, container, get, key } = dom(context);
  const changes: unknown[] = [];
  const show = (selectedRange: ChartRangeValue | null) =>
    render(
      h(CurveChart, {
        ...curve,
        title: 'Samples',
        selectedRange,
        onRangeChange: (value, details) => changes.push([value, details.reason]),
      }),
    );
  const click = (label: string) => {
    const button = Array.from(container.querySelectorAll('button')).find((node) => node.textContent === label);
    assert.ok(button);
    flushSync(() => button.click());
  };
  show(null);
  click('Select range');
  assert.deepEqual(changes, [[[2.5, 7.5], 'trigger-press']]);
  show([2, 6]);
  const span = get('[data-span-id=selected]');
  key(span, 'ArrowRight');
  assert.deepEqual(changes.at(-1), [[2.05, 6.05], 'move-key']);
  click('Clear range');
  assert.deepEqual(changes.at(-1), [null, 'clear-press']);
  assert.equal(get('[data-span-id=selected]'), span);
});

test('logarithmic brushing follows the plotted scale and keyboard steps remain in axis units', (context) => {
  const { render, get, key, pointer } = dom(context);
  const ranges: unknown[] = [];
  render(
    h(CurveChart, {
      ...curve,
      x: { ...curve.x, scale: 'log', domain: [1, 10000] },
      series: [
        {
          id: 'observed',
          label: 'Measured',
          points: [
            { x: 1, y: 1 },
            { x: 10000, y: 4 },
          ],
        },
      ],
      title: 'Curve',
      selectedRange: [10, 100],
      rangeStep: 1,
      onRangeChange: (value) => ranges.push(value),
    }),
  );
  const plot = get('[data-slot=chart-plot]');
  const box = plotBox(plot);
  const track = get('[data-slot=chart-range-track]');
  track.getBoundingClientRect = () => new DOMRect(box.left, 0, box.width, box.height);
  const span = get('[data-span-id=selected]');
  assert.equal(span.style.width, '25%');
  key(span, 'ArrowRight');
  key(span, 'ArrowRight', true);
  pointer(plot, 'pointerdown', box.x(5), box.y(2));
  pointer(plot, 'pointermove', box.x(7.5), box.y(3));
  pointer(plot, 'pointerup', box.x(7.5), box.y(3));
  assert.deepEqual(ranges, [
    [11, 101],
    [10, 101],
    [100, 1000],
  ]);
});
