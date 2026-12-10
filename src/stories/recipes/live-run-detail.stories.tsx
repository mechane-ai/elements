import type { Meta, StoryObj } from '@storybook/react-vite';
import { LiveRunDetail } from '../../../recipes/live-run-detail.tsx';

const meta = {
  title: 'Recipes/Live Run Detail',
  component: LiveRunDetail,
  tags: ['autodocs', 'manifest'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof LiveRunDetail>;

export default meta;

export const Example: StoryObj = {
  render: () => (
    <LiveRunDetail
      runId="run-482"
      runsHref="#runs"
      runRead={{
        status: 'ready',
        resourceKey: 'run:run-482',
        data: {
          id: 'run-482',
          name: 'Terra v4 evaluation',
          arena: 'Light vs Dark',
          state: 'running',
          completedMatches: 2,
          totalMatches: 4,
          entrantCount: 4,
          elapsedMs: 184_000,
          costUsd: 1.42,
          startedAtMs: Date.UTC(2026, 11, 10, 14, 0, 0),
          failureMessage: null,
          rawPayload: { runId: 'run-482', completedMatches: 2, totalMatches: 4 },
        },
      }}
      matchesRead={{
        status: 'ready',
        resourceKey: 'run:run-482',
        data: [
          {
            id: 'm-1',
            blueEntrant: 'Terra v4',
            redEntrant: 'Keen Rush',
            state: 'completed',
            completedTurns: 120,
            totalTurns: 120,
            winner: 'Terra v4',
            durationMs: 42_000,
            replayHref: '#match-m-1',
          },
          {
            id: 'm-2',
            blueEntrant: 'Terra v4',
            redEntrant: 'Macro Bot',
            state: 'running',
            completedTurns: 64,
            totalTurns: 120,
            winner: null,
            durationMs: null,
            replayHref: null,
          },
        ],
      }}
    />
  ),
};
