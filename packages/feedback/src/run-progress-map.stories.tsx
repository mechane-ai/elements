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

export const SwimLanes: Story = {
  args: {
    title: 'Evaluation lanes',
    plannedTotal: 20,
    completeSummary: 'All 20 matches complete',
    lanes: [
      {
        id: 'h2h',
        title: 'Head-to-head',
        summary: '14–6 overall',
        plannedTotal: 12,
        href: '#matrix',
        hrefLabel: 'Open matrix →',
        subjects: [
          {
            id: 'alpha',
            label: 'Alpha',
            secondary: '1640 Elo',
            summary: '5–1',
            href: '#opponents/alpha',
            items: Array.from({ length: 6 }, (_, idx) => ({
              id: `a-${idx + 1}`,
              label: `Seed ${idx + 1}`,
              state: idx === 4 ? 'negative' : 'positive',
              shortLabel: idx === 4 ? 'L' : 'W',
              href: `#matches/a-${idx + 1}`,
            })),
            benchmark: { value: 0.83, min: 0.4, max: 0.9, baseline: 0.68, deltaLabel: '+15.0 pp', rankLabel: '#1/6' },
          },
          {
            id: 'beta',
            label: 'Beta',
            secondary: '1580 Elo',
            summary: '3–3',
            href: '#opponents/beta',
            items: Array.from({ length: 6 }, (_, idx) => ({
              id: `b-${idx + 1}`,
              label: `Seed ${idx + 1}`,
              state: idx % 2 === 0 ? 'positive' : 'negative',
              shortLabel: idx % 2 === 0 ? 'W' : 'L',
              href: `#matches/b-${idx + 1}`,
            })),
            benchmark: { value: 0.5, min: 0.4, max: 0.9, baseline: 0.68, deltaLabel: '-18.0 pp', rankLabel: '#5/6' },
          },
        ],
      },
      {
        id: 'solo',
        title: 'Solo tasks',
        summary: '8 / 8 complete',
        plannedTotal: 8,
        href: '#solo',
        hrefLabel: 'Inspect solo →',
        items: Array.from({ length: 8 }, (_, idx) => ({
          id: `solo-${idx + 1}`,
          label: `Task ${idx + 1}`,
          state: 'complete',
          href: `#jobs/solo-${idx + 1}`,
        })),
      },
    ],
  },
};
