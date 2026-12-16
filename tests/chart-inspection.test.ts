import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { ScatterPlot } from '../packages/charts/src/cartesian/index.ts';
import { ChartLink } from '../packages/charts/src/index.ts';
import { dom } from './support/dom.ts';

await test('scatter readouts follow the mark under the pointer and clear over empty space', (context) => {
  const { render, get, key, pointer } = dom(context);
  const inspected: (string | null)[] = [];
  const selected: string[] = [];
  render(
    createElement(ChartLink, {
      onInspectedChange: (id) => inspected.push(id),
      children: createElement(ScatterPlot, {
        title: 'Cost and score',
        locale: 'en-US',
        x: { label: 'Cost', format: {} },
        y: { label: 'Score', format: {} },
        points: [
          { id: 'a', label: 'Oak', x: 1, y: 3 },
          { id: 'b', label: 'Elm', x: 5, y: 6 },
        ],
        onSelectedChange: (id) => selected.push(id),
      }),
    }),
  );
  const plot = get('[data-slot=chart-plot]');
  const oak = get('button[data-chart-mark=a]');
  const elm = get('button[data-chart-mark=b]');

  pointer(oak, 'pointerenter', 60, 90);
  pointer(get('button[data-chart-mark=a] span'), 'pointermove', 61, 90);
  pointer(elm, 'pointerenter', 200, 30);
  pointer(elm, 'pointermove', 201, 30);
  assert.deepEqual(inspected, ['a', 'b']);
  pointer(plot, 'pointermove', 130, 60);
  assert.deepEqual(inspected, ['a', 'b', null]);
  assert.deepEqual(selected, []);

  pointer(oak, 'pointerenter', 60, 90);
  pointer(oak, 'pointerdown', 60, 90);
  assert.equal(inspected.at(-1), 'a');
  pointer(oak, 'pointerup', 60, 90);
  pointer(oak, 'click', 60, 90);
  key(plot, 'ArrowRight');
  assert.equal(inspected.at(-1), 'b');
  key(plot, 'Enter');
  assert.deepEqual(selected, ['a', 'b']);
});
