import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Panel } from '../../../core/src/surfaces.tsx';
import { StatusMatrix } from './status-matrix.tsx';
import type { StatusMatrixCell, StatusMatrixOutcome, StatusMatrixSection } from './status-matrix.tsx';

const meta = {
  title: 'Charts/Status matrix',
  component: StatusMatrix,
  parameters: {
    docs: {
      description: {
        component:
          'StatusMatrix renders aligned rows and coordinate columns for discrete execution lifecycles, categorical outcomes, and numeric scores. Cells support grouped headers, bottom-edge progress bars for active jobs, real anchor navigation, single-tab-stop arrow navigation, and a fixed-height inspection readout.',
      },
    },
  },
} satisfies Meta<typeof StatusMatrix>;

export default meta;
type Story = StoryObj<typeof meta>;

const h2hOutcomes: Readonly<Record<string, StatusMatrixOutcome>> = {
  win: { label: 'Win', shortLabel: 'W', tone: 'positive' },
  loss: { label: 'Loss', shortLabel: 'L', tone: 'negative' },
  draw: { label: 'Draw', shortLabel: 'D', tone: 'neutral' },
};

const groupedSection: StatusMatrixSection = {
  id: 'h2h',
  label: 'Head-to-head matches',
  columnGroups: [
    { id: 'seed-1', label: 'Seed 1', columnIds: ['s1-light', 's1-dark'] },
    { id: 'seed-2', label: 'Seed 2', columnIds: ['s2-light', 's2-dark'] },
    { id: 'seed-3', label: 'Seed 3', columnIds: ['s3-light', 's3-dark'] },
  ],
  columns: [
    { id: 's1-light', label: 'Seed 1 · Light', shortLabel: 'L' },
    { id: 's1-dark', label: 'Seed 1 · Dark', shortLabel: 'D' },
    { id: 's2-light', label: 'Seed 2 · Light', shortLabel: 'L' },
    { id: 's2-dark', label: 'Seed 2 · Dark', shortLabel: 'D' },
    { id: 's3-light', label: 'Seed 3 · Light', shortLabel: 'L' },
    { id: 's3-dark', label: 'Seed 3 · Dark', shortLabel: 'D' },
  ],
  rows: [
    { id: 'baseline', label: 'Baseline v2', secondary: '1480 Elo', summary: '4–1–1' },
    { id: 'guardian', label: 'Guardian', secondary: '1542 Elo', summary: '2–2–0' },
    { id: 'striker', label: 'Striker', secondary: '1610 Elo', summary: '1–1–0' },
  ],
  summaryHeader: 'W–L–D',
};

const groupedCells: readonly StatusMatrixCell[] = [
  {
    id: 'm-1',
    sectionId: 'h2h',
    rowId: 'baseline',
    columnId: 's1-light',
    lifecycle: 'complete',
    result: { kind: 'outcome', outcomeId: 'win' },
    href: '#match/m-1',
    detail: '16,441 ticks · Replay available',
  },
  {
    id: 'm-2',
    sectionId: 'h2h',
    rowId: 'baseline',
    columnId: 's1-dark',
    lifecycle: 'complete',
    result: { kind: 'outcome', outcomeId: 'win' },
    href: '#match/m-2',
    detail: '14,910 ticks · Replay available',
  },
  {
    id: 'm-3',
    sectionId: 'h2h',
    rowId: 'baseline',
    columnId: 's2-light',
    lifecycle: 'complete',
    result: { kind: 'outcome', outcomeId: 'draw' },
    href: '#match/m-3',
    detail: '28,800 ticks · Turn limit',
  },
  {
    id: 'm-4',
    sectionId: 'h2h',
    rowId: 'baseline',
    columnId: 's2-dark',
    lifecycle: 'complete',
    result: { kind: 'outcome', outcomeId: 'win' },
    href: '#match/m-4',
    detail: '18,220 ticks · Replay available',
  },
  {
    id: 'm-5',
    sectionId: 'h2h',
    rowId: 'baseline',
    columnId: 's3-light',
    lifecycle: 'complete',
    result: { kind: 'outcome', outcomeId: 'loss' },
    href: '#match/m-5',
    detail: '19,040 ticks · Replay available',
  },
  {
    id: 'm-6',
    sectionId: 'h2h',
    rowId: 'baseline',
    columnId: 's3-dark',
    lifecycle: 'complete',
    result: { kind: 'outcome', outcomeId: 'win' },
    href: '#match/m-6',
    detail: '15,304 ticks · Replay available',
  },
  {
    id: 'm-7',
    sectionId: 'h2h',
    rowId: 'guardian',
    columnId: 's1-light',
    lifecycle: 'complete',
    result: { kind: 'outcome', outcomeId: 'loss' },
    href: '#match/m-7',
    detail: '21,110 ticks · Replay available',
  },
  {
    id: 'm-8',
    sectionId: 'h2h',
    rowId: 'guardian',
    columnId: 's1-dark',
    lifecycle: 'complete',
    result: { kind: 'outcome', outcomeId: 'win' },
    href: '#match/m-8',
    detail: '17,840 ticks · Replay available',
  },
  {
    id: 'm-9',
    sectionId: 'h2h',
    rowId: 'guardian',
    columnId: 's2-light',
    lifecycle: 'running',
    progress: { value: 4180, max: 28800 },
    detail: 'Tick 4,180 / 28,800 · 32s elapsed',
  },
  {
    id: 'm-10',
    sectionId: 'h2h',
    rowId: 'guardian',
    columnId: 's2-dark',
    lifecycle: 'retrying',
    progress: { value: 1200, max: 28800 },
    health: 'warning',
    detail: 'Attempt 2 · Worker restarted',
  },
  {
    id: 'm-11',
    sectionId: 'h2h',
    rowId: 'guardian',
    columnId: 's3-light',
    lifecycle: 'complete',
    result: { kind: 'outcome', outcomeId: 'loss' },
    href: '#match/m-11',
  },
  {
    id: 'm-12',
    sectionId: 'h2h',
    rowId: 'guardian',
    columnId: 's3-dark',
    lifecycle: 'complete',
    result: { kind: 'outcome', outcomeId: 'win' },
    href: '#match/m-12',
  },
  {
    id: 'm-13',
    sectionId: 'h2h',
    rowId: 'striker',
    columnId: 's1-light',
    lifecycle: 'complete',
    result: { kind: 'outcome', outcomeId: 'win' },
    href: '#match/m-13',
  },
  {
    id: 'm-14',
    sectionId: 'h2h',
    rowId: 'striker',
    columnId: 's1-dark',
    lifecycle: 'failed',
    href: '#match/m-14',
    detail: 'Exit 137 · Worker OOM',
  },
  {
    id: 'm-15',
    sectionId: 'h2h',
    rowId: 'striker',
    columnId: 's2-light',
    lifecycle: 'complete',
    result: { kind: 'outcome', outcomeId: 'loss' },
    href: '#match/m-15',
  },
  { id: 'm-16', sectionId: 'h2h', rowId: 'striker', columnId: 's2-dark', lifecycle: 'queued' },
  { id: 'm-17', sectionId: 'h2h', rowId: 'striker', columnId: 's3-light', lifecycle: 'queued' },
  { id: 'm-18', sectionId: 'h2h', rowId: 'striker', columnId: 's3-dark', lifecycle: 'canceled' },
];

const numericSection: StatusMatrixSection = {
  id: 'solo',
  label: 'Solo benchmark tasks',
  columns: [
    { id: 's1', label: 'Seed 1' },
    { id: 's2', label: 'Seed 2' },
    { id: 's3', label: 'Seed 3' },
    { id: 's4', label: 'Seed 4' },
  ],
  rows: [
    { id: 'forage', label: 'Forage', summary: '76.5%' },
    { id: 'maze', label: 'Maze', summary: '0.0%' },
    { id: 'craft', label: 'Craft', summary: 'Running' },
  ],
  summaryHeader: 'Mean',
  valueFormat: { style: 'percent', maximumFractionDigits: 1 },
  domain: [0, 1],
};

const numericCells: readonly StatusMatrixCell[] = [
  {
    id: 'n-1',
    sectionId: 'solo',
    rowId: 'forage',
    columnId: 's1',
    lifecycle: 'complete',
    result: { kind: 'numeric', value: 0.765 },
    href: '#job/n-1',
  },
  {
    id: 'n-2',
    sectionId: 'solo',
    rowId: 'forage',
    columnId: 's2',
    lifecycle: 'complete',
    result: { kind: 'numeric', value: 0.812 },
    href: '#job/n-2',
  },
  {
    id: 'n-3',
    sectionId: 'solo',
    rowId: 'forage',
    columnId: 's3',
    lifecycle: 'complete',
    result: { kind: 'numeric', value: 0.718 },
    href: '#job/n-3',
  },
  {
    id: 'n-4',
    sectionId: 'solo',
    rowId: 'forage',
    columnId: 's4',
    lifecycle: 'complete',
    result: { kind: 'numeric', value: 0.765 },
    href: '#job/n-4',
  },
  {
    id: 'n-5',
    sectionId: 'solo',
    rowId: 'maze',
    columnId: 's1',
    lifecycle: 'complete',
    result: { kind: 'numeric', value: 0 },
    href: '#job/n-5',
  },
  {
    id: 'n-6',
    sectionId: 'solo',
    rowId: 'maze',
    columnId: 's2',
    lifecycle: 'complete',
    result: { kind: 'numeric', value: 0 },
    href: '#job/n-6',
  },
  { id: 'n-7', sectionId: 'solo', rowId: 'maze', columnId: 's3', lifecycle: 'queued' },
  { id: 'n-8', sectionId: 'solo', rowId: 'maze', columnId: 's4', lifecycle: 'skipped' },
  {
    id: 'n-9',
    sectionId: 'solo',
    rowId: 'craft',
    columnId: 's1',
    lifecycle: 'running',
    progress: { value: 65, max: 100 },
    detail: '65 / 100 episodes',
  },
  { id: 'n-10', sectionId: 'solo', rowId: 'craft', columnId: 's2', lifecycle: 'failed', detail: 'Timeout after 10m' },
  { id: 'n-11', sectionId: 'solo', rowId: 'craft', columnId: 's3', lifecycle: 'queued' },
  { id: 'n-12', sectionId: 'solo', rowId: 'craft', columnId: 's4', lifecycle: 'queued' },
];

function InteractiveMatrix(): ReactNode {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <Panel>
      <StatusMatrix
        title="Tournament evaluation matrix"
        description="Synthetic match outcomes by opponent, seed, and starting side."
        locale="en-US"
        sections={[groupedSection]}
        cells={groupedCells}
        outcomes={h2hOutcomes}
        selected={selected}
        onSelectedChange={setSelected}
      />
    </Panel>
  );
}

export const CategoricalGrouped: Story = {
  args: {
    title: 'Tournament evaluation matrix',
    locale: 'en-US',
    sections: [groupedSection],
    cells: groupedCells,
    outcomes: h2hOutcomes,
  },
  render: () => <InteractiveMatrix />,
};

export const NumericScores: Story = {
  args: {
    title: 'Solo benchmark runs',
    description: 'Zero percent completed scores stay distinct from queued cells.',
    locale: 'en-US',
    sections: [numericSection],
    cells: numericCells,
  },
};
