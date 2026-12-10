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
          title: 'Terra v4 vs Keen Rush',
          blueEntrant: 'Terra v4',
          redEntrant: 'Keen Rush',
          outcomeLabel: 'Terra v4 won',
          outcomeTone: 'positive',
          stageState: 'ready',
          maxTick: 120,
          scoreAt: (tick) => ({ blue: Math.round(tick / 10), red: Math.round(tick / 15) }),
          messagesUpTo: (tick) => [
            {
              id: 'msg-1',
              kind: 'assistant',
              author: 'Terra v4',
              timestamp: '00:12',
              text: `Tick ${tick}: expanding center.`,
            },
          ],
        },
      }}
      renderStage={(match, tick, viewport) => (
        <Text>{`${match.title} · tick ${tick} (${viewport.width}×${viewport.height})`}</Text>
      )}
    />
  ),
};
