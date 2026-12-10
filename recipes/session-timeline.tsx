import { chartSurface } from '@mechane-ai/elements/charts';
import type { WaterfallItem } from '@mechane-ai/elements/charts/timeline';
import { detailItems, detailsSurface } from '@mechane-ai/elements/collections';
import { WorkspacePage } from '@mechane-ai/elements/layout';
import { useState } from 'react';

type SessionProps = {
  readonly title: string;
  readonly steps: ReadonlyArray<WaterfallItem>;
  readonly durationMs: number;
};

const milliseconds = { style: 'unit', unit: 'millisecond', unitDisplay: 'short' } as const;

/**
 * Inspect an agent session's measured activity on a waterfall timeline inside a typed `chartSurface`, paired with a
 * `detailsSurface` properties rail revealing the selected step's exact recorded result. A step with missing endpoints
 * stays unavailable.
 */
export function SessionTimeline({ title, steps, durationMs }: SessionProps) {
  const [selectedId, select] = useState<string | null>(null);
  const selected = steps.find((step) => step.id === selectedId);

  return (
    <WorkspacePage
      title={title}
      body={{
        kind: 'single',
        facts: [
          { label: 'Steps', value: steps.length },
          { label: 'Duration', value: `${durationMs} ms` },
        ],
        properties: detailsSurface({
          fields:
            selected === undefined
              ? [detailItems.text('Selected step', 'None')]
              : [
                  detailItems.text('Step', selected.label),
                  detailItems.text('Result', selected.detail),
                  detailItems.text('Duration', selected.summary),
                ],
        }),
        surface: chartSurface({
          chart: 'waterfall',
          title: 'Session timeline',
          props: {
            items: steps,
            start: 0,
            end: durationMs,
            locale: 'en-US',
            rowLabel: 'Step',
            summaryLabel: 'Duration',
            emptyLabel: 'No recorded activity.',
            offsetFormat: milliseconds,
            selected: selectedId,
            onSelectedChange: select,
            onClearSelection: () => select(null),
          },
        }),
      }}
    />
  );
}
