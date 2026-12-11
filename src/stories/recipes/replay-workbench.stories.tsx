import { Text } from '@mechane-ai/elements';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ReplayWorkbench } from '../../../recipes/replay-workbench.tsx';

const meta = {
  title: 'Recipes/Replay Workbench',
  component: ReplayWorkbench,
  tags: ['autodocs', 'manifest'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof ReplayWorkbench>;

export default meta;

export const Example: StoryObj = {
  render: () => (
    <ReplayWorkbench
      runHref="#run-482"
      read={{
        status: 'ready',
        resourceKey: 'replay:m-1',
        data: {
          id: 'm-1',
          title: 'Planner v4 vs Baseline v2',
          agentA: 'Planner v4',
          agentB: 'Baseline v2',
          outcomeLabel: 'Planner v4 won',
          outcomeTone: 'positive',
          stageState: 'ready',
          maxTick: 120,
          scoreAt: (tick) => ({ agentA: Math.round(tick / 10), agentB: Math.round(tick / 15) }),
          messagesUpTo: (tick) => [
            {
              id: 'msg-1',
              kind: 'assistant',
              author: 'Planner v4',
              timestamp: '00:12',
              text: `Tick ${tick}: proposing trade allocation.`,
            },
          ],
        },
      }}
      renderStage={(matchup, tick, viewport) => (
        <Text>{`${matchup.title} · tick ${tick} (${viewport.width}×${viewport.height})`}</Text>
      )}
    />
  ),
};
