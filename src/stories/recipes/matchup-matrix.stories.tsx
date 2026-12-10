import type { Meta, StoryObj } from '@storybook/react-vite';
import { MatchupMatrix } from '../../../recipes/matchup-matrix.tsx';

const meta = {
  title: 'Recipes/Matchup Matrix',
  component: MatchupMatrix,
  tags: ['autodocs', 'manifest'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof MatchupMatrix>;

export default meta;

export const Example: StoryObj = {
  render: () => (
    <MatchupMatrix
      pairHref={(rowId, colId) => `#pair-${rowId}-${colId}`}
      entrantHref={(id) => `#entrant-${id}`}
      read={{
        status: 'ready',
        resourceKey: 'matchups:lvd',
        data: {
          arenaName: 'Light vs Dark',
          entrantCount: 2,
          scoredPairs: 2,
          totalMatches: 24,
          matrix: {
            rows: [
              { id: 'terra', label: 'Terra v4', axisLabel: 'Terra' },
              { id: 'keen', label: 'Keen Rush', axisLabel: 'Keen' },
            ],
            columns: [
              { id: 'terra', label: 'Terra v4', axisLabel: 'Terra' },
              { id: 'keen', label: 'Keen Rush', axisLabel: 'Keen' },
            ],
            cells: [
              { id: 'terra:terra', rowId: 'terra', columnId: 'terra', kind: 'masked', reason: 'Self matchup' },
              { id: 'terra:keen', rowId: 'terra', columnId: 'keen', kind: 'value', value: 0.75 },
              { id: 'keen:terra', rowId: 'keen', columnId: 'terra', kind: 'value', value: 0.25 },
              { id: 'keen:keen', rowId: 'keen', columnId: 'keen', kind: 'masked', reason: 'Self matchup' },
            ],
          },
        },
      }}
    />
  ),
};
