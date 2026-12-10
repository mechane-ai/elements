import type { Meta, StoryObj } from '@storybook/react-vite';
import * as stylex from '@stylexjs/stylex';
import { Stack } from '../../core/src/index.ts';
import { Panel } from '../../core/src/surfaces.tsx';
import { StagePipeline } from './stage-pipeline.tsx';
import type { StagePipelineStage } from './stage-pipeline.tsx';

const meta = {
  title: 'Feedback/Stage pipeline',
  component: StagePipeline,
  parameters: {
    docs: {
      description: {
        component:
          'StagePipeline renders an ordered sequence of workflow stages across pending, active, complete, failed, and skipped states. Each state combines distinct geometry, iconography, semantic color tokens, and screen-reader status text without noisy live-region announcements. Horizontal pipelines collapse to a vertical stepper below 640px.',
      },
    },
  },
} satisfies Meta<typeof StagePipeline>;

export default meta;
type Story = StoryObj<typeof meta>;

const styles = stylex.create({ narrowFrame: { maxWidth: 320, width: '100%' } });

const activeMidRunStages: readonly StagePipelineStage[] = [
  { id: 'provision', label: 'Provision', state: 'complete', detail: '12s' },
  { id: 'build', label: 'Build image', state: 'complete', detail: 'BASIC ok' },
  {
    id: 'verify',
    label: 'Run evals',
    state: 'active',
    detail: '8 / 12',
    progress: { value: 8, max: 12, label: '8 of 12 evals complete' },
  },
  { id: 'publish', label: 'Publish', state: 'pending' },
];

const allCompleteStages: readonly StagePipelineStage[] = [
  { id: 'fetch', label: 'Fetch snapshot', state: 'complete', detail: '4s' },
  { id: 'compile', label: 'Compile', state: 'complete', detail: '29s' },
  {
    id: 'verify',
    label: 'Verify suite',
    state: 'complete',
    detail: '12 / 12',
    progress: { value: 12, max: 12, label: '12 of 12 checks passed' },
  },
  { id: 'release', label: 'Release', state: 'complete', detail: 'v0.130.2' },
];

const failedMidwayStages: readonly StagePipelineStage[] = [
  { id: 'checkout', label: 'Checkout', state: 'complete', detail: '3s' },
  {
    id: 'tests',
    label: 'Integration checks',
    state: 'failed',
    detail: '5 / 12 failed',
    progress: { value: 5, max: 12, label: '5 of 12 integration checks completed before failure' },
  },
  { id: 'package', label: 'Pack archive', state: 'pending' },
  { id: 'deploy', label: 'Deploy', state: 'pending' },
];

const skippedStageList: readonly StagePipelineStage[] = [
  { id: 'lint', label: 'Static checks', state: 'complete', detail: '2s' },
  { id: 'migrate', label: 'DB migration', state: 'skipped', detail: 'No schema diff' },
  { id: 'rollout', label: 'Canary rollout', state: 'active', detail: '18s' },
  { id: 'promote', label: 'Promote', state: 'pending' },
];

const concurrentActiveStages: readonly StagePipelineStage[] = [
  { id: 'prepare', label: 'Prepare inputs', state: 'complete', detail: '6s' },
  {
    id: 'shard-a',
    label: 'Eval shard A',
    state: 'active',
    detail: '14 / 20',
    progress: { value: 14, max: 20, label: '14 of 20 shard A tasks complete' },
  },
  {
    id: 'shard-b',
    label: 'Eval shard B',
    state: 'active',
    detail: '9 / 20',
    progress: { value: 9, max: 20, label: '9 of 20 shard B tasks complete' },
  },
  { id: 'aggregate', label: 'Aggregate report', state: 'pending' },
];

export const ActiveMidRun: Story = { args: { label: 'Deployment pipeline', stages: activeMidRunStages } };

export const AllComplete: Story = { args: { label: 'Completed release pipeline', stages: allCompleteStages } };

export const FailedMidway: Story = { args: { label: 'Failed verification pipeline', stages: failedMidwayStages } };

export const SkippedStage: Story = {
  args: { label: 'Rollout pipeline with skipped migration', stages: skippedStageList },
};

export const ConcurrentActive: Story = {
  args: { label: 'Parallel evaluation pipeline', stages: concurrentActiveStages },
};

export const VerticalLayout: Story = {
  args: { label: 'Vertical deployment pipeline', stages: activeMidRunStages, orientation: 'vertical' },
  render: (args) => (
    <Stack>
      <Panel>
        <div {...stylex.props(styles.narrowFrame)}>
          <StagePipeline {...args} />
        </div>
      </Panel>
    </Stack>
  ),
};
