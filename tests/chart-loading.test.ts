import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement, isValidElement } from 'react';
import { BarChart } from '../packages/charts/src/cartesian/index.ts';
import { chartSurface } from '../packages/charts/src/index.ts';
import type { ChartPlaceholderProps, ChartSurfaceInput } from '../packages/charts/src/index.ts';
import { resolveSurfaceRecord } from '../packages/foundations/src/surface-descriptor.ts';
import { dom } from './support/dom.ts';

const readings = {
  locale: 'en-US',
  valueFormat: {},
  categories: [{ id: 'a', label: 'Monday' }],
  series: [{ id: 'steps', label: 'Steps', values: [4256] }],
};

function placeholder(input: ChartSurfaceInput) {
  const record = resolveSurfaceRecord(chartSurface(input));
  const node = record.renderPlaceholder({ surfaceId: 'activity', owner: 'page', isTabSoleSurface: false });
  assert.ok(isValidElement<ChartPlaceholderProps>(node));
  return node.props;
}

await test('cold chart surfaces reserve the named height and legend without invoking a data-dependent selector', () => {
  const defaults = placeholder({ chart: 'bar', title: 'Steps', props: () => assert.fail('No data yet') });
  assert.equal(defaults.height, 'compact');
  assert.equal(defaults.hasLegend, true);

  const tall = placeholder({
    chart: 'bar',
    title: 'Steps',
    props: { ...readings, height: 'tall', description: 'Daily total' },
  });
  assert.equal(tall.height, 'tall');
  assert.equal(tall.description, 'Daily total');
  assert.equal(tall.hasLegend, true);
});

await test('a chart fits its container on the first frame and follows subsequent resizes', (context) => {
  const { render, get, resize } = dom(context);
  window.HTMLElement.prototype.getBoundingClientRect = () => new window.DOMRect(0, 0, 294, 160);
  render(createElement(BarChart, { ...readings, title: 'Steps' }));
  const plot = get('svg[height="160"]');
  assert.equal(plot.getAttribute('viewBox'), '0 0 294 160');
  resize(plot.parentElement!, 480, 160);
  assert.equal(plot.getAttribute('viewBox'), '0 0 480 160');
});

await test('PageInset owns chart spacing within a full-width section', async (context) => {
  const { PageInset } = await import('../packages/layout/src/index.ts');
  const { verifyMechaneDocument } = await import('../packages/verify/src/index.ts');
  const { container, render } = dom(context);
  const chart = createElement(BarChart, { ...readings, title: 'Steps' });
  const hasViolation = () =>
    verifyMechaneDocument(container).violations.some(({ code }) => code === 'chart-in-full-bleed');
  const section = { 'data-mechane-bleed': 'full' };
  render(createElement('section', section, chart));
  assert.equal(hasViolation(), true);
  render(createElement('section', section, createElement(PageInset, { children: chart })));
  assert.equal(hasViolation(), false);
});
