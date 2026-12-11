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
      agentHref={(id) => `#agent-${id}`}
      read={{
        status: 'ready',
        resourceKey: 'matchups:negotiation',
        data: {
          suiteName: 'Negotiation suite',
          agentCount: 2,
          scoredPairs: 2,
          totalMatchups: 24,
          matrix: {
            rows: [
              { id: 'planner', label: 'Planner v4', axisLabel: 'Planner' },
              { id: 'baseline', label: 'Baseline v2', axisLabel: 'Baseline' },
            ],
            columns: [
              { id: 'planner', label: 'Planner v4', axisLabel: 'Planner' },
              { id: 'baseline', label: 'Baseline v2', axisLabel: 'Baseline' },
            ],
            cells: [
              { id: 'planner:planner', rowId: 'planner', columnId: 'planner', kind: 'masked', reason: 'Self matchup' },
              { id: 'planner:baseline', rowId: 'planner', columnId: 'baseline', kind: 'value', value: 0.75 },
              { id: 'baseline:planner', rowId: 'baseline', columnId: 'planner', kind: 'value', value: 0.25 },
              {
                id: 'baseline:baseline',
                rowId: 'baseline',
                columnId: 'baseline',
                kind: 'masked',
                reason: 'Self matchup',
              },
            ],
          },
        },
      }}
    />
  ),
};
