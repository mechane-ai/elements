import type { Meta, StoryObj } from '@storybook/react-vite';
import { RunProgressMap } from './run-progress-map.tsx';
import type { RunProgressCohort, RunProgressItem } from './run-progress-map.tsx';

const meta = {
  title: 'Feedback/Run progress map',
  component: RunProgressMap,
  parameters: {
    docs: {
      description: {
        component:
          'RunProgressMap renders a bounded one-screen execution progress overview whose layout regime is selected deterministically from `plannedTotal`: labeled tiles (1–12), a 12-column packed square grid (13–96), or up to 6 cohort summary strips (97+). Geometry stays fixed from `t = 0` without mid-run layout jumps.',
      },
    },
  },
} satisfies Meta<typeof RunProgressMap>;

export default meta;
type Story = StoryObj<typeof meta>;

const smallItems: readonly RunProgressItem[] = [
  {
    id: 'j-1',
    label: 'Seed 1 · Light',
    secondary: 'vs Baseline',
    state: 'positive',
    shortLabel: 'W',
    detail: '16,441 ticks',
    href: '#job/j-1',
  },
  {
    id: 'j-2',
    label: 'Seed 1 · Dark',
    secondary: 'vs Baseline',
    state: 'negative',
    shortLabel: 'L',
    detail: '19,210 ticks',
    href: '#job/j-2',
  },
  {
    id: 'j-3',
    label: 'Seed 2 · Light',
    secondary: 'vs Guardian',
    state: 'running',
    shortLabel: '●',
    detail: 'Tick 4,180 / 28,800',
  },
  { id: 'j-4', label: 'Seed 2 · Dark', secondary: 'vs Guardian', state: 'queued', shortLabel: '○' },
];

const packedItems: readonly RunProgressItem[] = Array.from({ length: 48 }, (_, index) => {
  const num = index + 1;

  if (num <= 18) {
    return {
      id: `p-${num}`,
      label: `Match ${num}`,
      state: 'positive',
      shortLabel: 'W',
      href: `#job/p-${num}`,
      detail: 'Win · Replay ready',
    };
  }

  if (num <= 28) {
    return {
      id: `p-${num}`,
      label: `Match ${num}`,
      state: 'negative',
      shortLabel: 'L',
      href: `#job/p-${num}`,
      detail: 'Loss · Replay ready',
    };
  }

  if (num <= 31) {
    return {
      id: `p-${num}`,
      label: `Match ${num}`,
      state: 'neutral',
      shortLabel: 'D',
      href: `#job/p-${num}`,
      detail: 'Draw · Turn limit',
    };
  }

  if (num === 32) {
    return {
      id: `p-${num}`,
      label: `Match ${num}`,
      state: 'failed',
      shortLabel: '×',
      href: `#job/p-${num}`,
      detail: 'Exit 137 · Worker OOM',
    };
  }

  if (num <= 38) {
    return {
      id: `p-${num}`,
      label: `Match ${num}`,
      state: 'running',
      shortLabel: '●',
      detail: 'Running · 42% complete',
    };
  }

  return { id: `p-${num}`, label: `Match ${num}`, state: 'queued', shortLabel: '○' };
});

const largeCohorts: readonly RunProgressCohort[] = [
  {
    id: 'c-1',
    label: 'Tier 1 opponents',
    secondary: '16 policies',
    planned: 400,
    completed: 340,
    errors: 1,
    running: 24,
    queued: 35,
    positive: 210,
    neutral: 30,
    negative: 100,
    href: '#jobs?cohort=tier-1',
  },
  {
    id: 'c-2',
    label: 'Tier 2 opponents',
    secondary: '16 policies',
    planned: 400,
    completed: 280,
    errors: 0,
    running: 32,
    queued: 88,
    positive: 188,
    neutral: 22,
    negative: 70,
    href: '#jobs?cohort=tier-2',
  },
  {
    id: 'c-3',
    label: 'Solo benchmarks',
    secondary: '12 suites',
    planned: 200,
    completed: 120,
    errors: 2,
    running: 16,
    queued: 62,
    href: '#jobs?cohort=solo',
  },
];

export const SmallTilesRegime: Story = { args: { title: 'Quick validation run', plannedTotal: 4, items: smallItems } };

export const PackedGridRegime: Story = {
  args: { title: 'Division tournament run', plannedTotal: 48, items: packedItems },
};

export const CohortStripsRegime: Story = {
  args: { title: 'Full evaluation sweep', plannedTotal: 1000, cohorts: largeCohorts },
};
