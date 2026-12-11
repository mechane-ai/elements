import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createElement, isValidElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { timeAxisTicks } from '../packages/charts/src/plot/plot-layout.ts';
import { TIME_STEP_DAY_MS, timeTicks } from '../packages/charts/src/plot/ticks.ts';
import { defineSurface } from '../packages/extend/src/index.ts';
import type { ExtensionSurfacePlaceholderProps, ExtensionSurfaceProps } from '../packages/extend/src/index.ts';
import { resolveSurfaceRecord } from '../packages/foundations/src/surface-descriptor.ts';

type DemoData = { readonly label: string };
type DemoConfig = { readonly prefix: string };

function StableDemoView({ data, config }: ExtensionSurfaceProps<DemoData, DemoConfig>) {
  return createElement('div', null, `${config.prefix}:${data.label}`);
}

function StableDemoPlaceholder({ config }: ExtensionSurfacePlaceholderProps<DemoConfig>) {
  return createElement('div', { 'data-placeholder': config.prefix }, 'Loading');
}

await describe('0.142.3 daily time ticks and stable config-driven defineSurface', async () => {
  await test('timeTicks respects minStep and timeAxisTicks prevents duplicate day-only function formatter labels', () => {
    const start = Date.parse('2026-12-08T00:00:00Z');
    const stop = Date.parse('2026-12-11T00:00:00Z');

    const dailyOnly = timeTicks({ domain: [start, stop], count: 7, zoneOffset: 0, minStep: TIME_STEP_DAY_MS });
    assert.equal(dailyOnly.length, 4);

    const dayFormatter = (timestamp: number) =>
      new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(timestamp),
      );

    const axis = timeAxisTicks({ domain: [start, stop], length: 720, locale: 'en-US', timeFormat: dayFormatter });

    assert.deepEqual(axis.labels, ['Dec 8, 2026', 'Dec 9, 2026', 'Dec 10, 2026', 'Dec 11, 2026']);
    assert.equal(new Set(axis.labels).size, axis.labels.length);

    // Intraday timestamp charts keep sub-day precision untouched.
    const intraday = timeAxisTicks({
      domain: [Date.parse('2026-12-08T00:00:00Z'), Date.parse('2026-12-08T06:00:00Z')],
      length: 600,
      locale: 'en-US',
      timeFormat: { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' },
    });
    assert.ok(intraday.values.length >= 4);
    assert.equal(new Set(intraday.labels).size, intraday.labels.length);
  });

  await test('defineSurface with config preserves identical React component type across factory calls', () => {
    const first = defineSurface<'detail', DemoData, DemoConfig>({
      kind: 'detail',
      config: { prefix: 'v1' },
      render: StableDemoView,
      placeholder: StableDemoPlaceholder,
    });
    const second = defineSurface<'detail', DemoData, DemoConfig>({
      kind: 'detail',
      config: { prefix: 'v2' },
      render: StableDemoView,
      placeholder: StableDemoPlaceholder,
    });

    const host = {
      surfaceId: 's1',
      owner: 'page' as const,
      headingId: 'h1',
      isTabSoleSurface: false,
      isInspectorRail: false,
    };

    const el1 = resolveSurfaceRecord(first).render({ label: 'Neo-Kent' }, host);
    const el2 = resolveSurfaceRecord(second).render({ label: 'Neo-Kent' }, host);

    assert.ok(isValidElement(el1));
    assert.ok(isValidElement(el2));
    assert.equal(el1.type, StableDemoView);
    assert.equal(el2.type, StableDemoView);
    assert.equal(el1.type, el2.type);
    assert.match(renderToStaticMarkup(el1), /v1:Neo-Kent/);
    assert.match(renderToStaticMarkup(el2), /v2:Neo-Kent/);

    const ph1 = resolveSurfaceRecord(first).renderPlaceholder(host);
    const ph2 = resolveSurfaceRecord(second).renderPlaceholder(host);
    assert.ok(isValidElement(ph1));
    assert.ok(isValidElement(ph2));
    assert.equal(ph1.type, StableDemoPlaceholder);
    assert.equal(ph2.type, StableDemoPlaceholder);
  });
});
