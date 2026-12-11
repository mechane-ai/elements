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
          name: 'Planner v4 evaluation',
          suiteName: 'Negotiation suite',
          state: 'running',
          completedMatchups: 2,
          totalMatchups: 4,
          agentCount: 4,
          elapsedMs: 184_000,
          costUsd: 1.42,
          startedAtMs: Date.UTC(2026, 11, 10, 14, 0, 0),
          failureMessage: null,
          rawPayload: { runId: 'run-482', completedMatchups: 2, totalMatchups: 4 },
        },
      }}
      matchupsRead={{
        status: 'ready',
        resourceKey: 'run:run-482',
        data: [
          {
            id: 'm-1',
            agentA: 'Planner v4',
            agentB: 'Baseline v2',
            state: 'completed',
            completedTurns: 120,
            totalTurns: 120,
            winner: 'Planner v4',
            durationMs: 42_000,
            replayHref: '#matchup-m-1',
          },
          {
            id: 'm-2',
            agentA: 'Planner v4',
            agentB: 'Scout v3',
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
