import * as stylex from '@stylexjs/stylex';
import { createChange, definePrimitive } from '@ui-sdk/core';
import type { ChangeDetails } from '@ui-sdk/core';
import { usePart, usePrimitive } from '@ui-sdk/react/primitive';
import type { PrimitiveHandle } from '@ui-sdk/react/primitive';
import { useId, useMemo } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { FloatingHoverCard, useFloatingHoverCard } from '../../../core/src/floating-hover-card.tsx';
import type { FloatingHoverContent } from '../../../core/src/floating-hover-card.tsx';
import { accessibility } from '../../../foundations/src/accessibility.ts';
import type { SyncVoid } from '../../../foundations/src/action.ts';
import { conditions, layers } from '../../../foundations/src/constants.stylex.ts';
import { isCurrentPageClick } from '../../../foundations/src/current-page-click.ts';
import {
  chartColors,
  colors,
  controls,
  motion,
  radii,
  spacing,
  typography,
} from '../../../foundations/src/tokens.stylex.ts';
import { ChartFrame } from '../chart-frame.tsx';
import type { ChartReport } from '../chart-frame.tsx';
import { formatValue } from '../figure/figure-format.ts';
import { FigureEmpty } from '../figure/figure-frame.tsx';

export type StatusMatrixLifecycle =
  | 'queued'
  | 'running'
  | 'retrying'
  | 'complete'
  | 'failed'
  | 'canceled'
  | 'skipped'
  | 'unavailable';

export type StatusMatrixOutcomeTone = 'positive' | 'negative' | 'neutral' | 'warning' | 'accent';

export type StatusMatrixHealth = 'warning' | 'stale';

export type StatusMatrixDensity = 'regular' | 'compact';

export interface StatusMatrixNumericScale {
  readonly baseline: number;
  readonly min: number;
  readonly max: number;
  readonly palette?: 'diverging' | 'sequential' | undefined;
}

export interface StatusMatrixOutcome {
  readonly label: string;
  readonly shortLabel: string;
  readonly tone: StatusMatrixOutcomeTone;
}

export type StatusMatrixResult =
  | { readonly kind: 'outcome'; readonly outcomeId: string; readonly label?: string | undefined }
  | { readonly kind: 'numeric'; readonly value: number };

export interface StatusMatrixColumnGroup {
  readonly id: string;
  readonly label: string;
  readonly columnIds: readonly string[];
}

export interface StatusMatrixColumn {
  readonly id: string;
  readonly label: string;
  readonly shortLabel?: string | undefined;
}

export interface StatusMatrixRow {
  readonly id: string;
  readonly label: string;
  readonly secondary?: string | undefined;
  readonly summary?: string | undefined;
  readonly groupId?: string | undefined;
  readonly groupLabel?: string | undefined;
  readonly groupSecondary?: string | undefined;
  readonly subLabel?: string | undefined;
  readonly groupSummary?: string | undefined;
  readonly subSummary?: string | undefined;
  readonly numericScale?: StatusMatrixNumericScale | undefined;
}

export interface StatusMatrixSection {
  readonly id: string;
  readonly label?: string | undefined;
  readonly columnGroups?: readonly StatusMatrixColumnGroup[] | undefined;
  readonly columns: readonly StatusMatrixColumn[];
  readonly rows: readonly StatusMatrixRow[];
  readonly subLabelHeader?: string | undefined;
  readonly subSummaryHeader?: string | undefined;
  readonly summaryHeader?: string | undefined;
  readonly valueFormat?: Intl.NumberFormatOptions | undefined;
  readonly domain?: readonly [number, number] | undefined;
  readonly numericScale?: StatusMatrixNumericScale | undefined;
}

export interface StatusMatrixCell {
  readonly id: string;
  readonly sectionId?: string | undefined;
  readonly rowId: string;
  readonly columnId: string;
  readonly lifecycle: StatusMatrixLifecycle;
  readonly result?: StatusMatrixResult | undefined;
  readonly health?: StatusMatrixHealth | undefined;
  readonly progress?: { readonly value: number; readonly max: number } | undefined;
  readonly href?: string | undefined;
  readonly onNavigate?: (() => SyncVoid) | undefined;
  readonly detail?: string | undefined;
  readonly ariaLabel?: string | undefined;
}

export type StatusMatrixSelectReason = 'item-press' | 'link-press' | 'escape-key' | 'imperative';

export type StatusMatrixSelectDetails = ChangeDetails<StatusMatrixSelectReason>;

export interface StatusMatrixProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly report?: ChartReport | undefined;
  readonly locale: string;
  readonly headerStatus?: ReactNode;
  readonly footerLegend?: boolean | undefined;
  readonly density?: StatusMatrixDensity | undefined;
  readonly sections: readonly StatusMatrixSection[];
  readonly cells: readonly StatusMatrixCell[];
  readonly outcomes?: Readonly<Record<string, StatusMatrixOutcome>> | undefined;
  readonly emptyLabel?: string | undefined;
  readonly selected?: string | null | undefined;
  readonly onSelectedChange?: ((cellId: string | null, details: StatusMatrixSelectDetails) => void) | undefined;
}

export interface StatusMatrixCoordinate {
  readonly sectionIndex: number;
  readonly rowIndex: number;
  readonly columnIndex: number;
}

interface SectionGridShape {
  readonly rowCount: number;
  readonly columnCount: number;
}

interface ColumnGroupSpan {
  readonly key: string;
  readonly label: string | null;
  readonly span: number;
  readonly isGroupStart: boolean;
}

interface RowGroupEntry {
  readonly groupId: string | null;
  readonly groupStartIndex: number;
  readonly groupSpan: number;
  readonly isGroupStart: boolean;
  readonly isGroupedSubRow: boolean;
  readonly hasGroupBoundaryAbove: boolean;
  readonly displayGroupLabel: string;
  readonly displayGroupSecondary: string | undefined;
  readonly displayGroupSummary: string | undefined;
}

type NumericTone = 'sequential' | 'diverging-positive' | 'diverging-negative' | 'diverging-neutral';

interface ResolvedCellPresentation {
  readonly glyph: string;
  readonly statusText: string;
  readonly kind:
    | 'queued'
    | 'running'
    | 'retrying'
    | 'outcome-positive'
    | 'outcome-negative'
    | 'outcome-neutral'
    | 'outcome-warning'
    | 'outcome-accent'
    | 'numeric'
    | 'complete-generic'
    | 'failed'
    | 'muted';
  readonly numericFill?: string | undefined;
  readonly numericTone?: NumericTone | undefined;
  readonly progressPercent?: number | undefined;
}

interface LegendEntry {
  readonly key: string;
  readonly label: string;
  readonly glyph: string;
  readonly swatch:
    | 'queued'
    | 'running'
    | 'retrying'
    | 'outcome-positive'
    | 'outcome-negative'
    | 'outcome-neutral'
    | 'outcome-warning'
    | 'outcome-accent'
    | 'numeric'
    | 'numeric-diverging-positive'
    | 'numeric-diverging-negative'
    | 'failed'
    | 'muted'
    | 'health-warning'
    | 'health-stale';
}

const DEFAULT_DOMAIN: readonly [number, number] = [0, 1];
const DEFAULT_EMPTY_LABEL = 'No matrix entries available.';
const DEFAULT_NUMERIC_FORMAT: Intl.NumberFormatOptions = { maximumFractionDigits: 1 };
const NAVIGATION_KEYS: ReadonlySet<string> = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
]);

const activePulse = stylex.keyframes({ '0%': { opacity: 1 }, '50%': { opacity: 0.45 }, '100%': { opacity: 1 } });

const styles = stylex.create({
  sections: { display: 'flex', flexDirection: 'column', gap: spacing.lg, minWidth: 0 },
  section: { display: 'flex', flexDirection: 'column', gap: spacing.xs, minWidth: 0 },
  sectionHeading: {
    margin: 0,
    color: colors.ink,
    fontFamily: typography.fontFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontWeight: typography.strongWeight,
  },
  scroll: { overflowX: 'auto', minWidth: 0, maxWidth: '100%', WebkitOverflowScrolling: 'touch' },
  table: {
    borderCollapse: 'separate',
    borderSpacing: '0 2px',
    width: 'max-content',
    minWidth: '100%',
    fontFamily: typography.fontFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    color: colors.ink,
  },
  cornerHead: {
    position: 'sticky',
    insetInlineStart: 0,
    zIndex: layers.sticky,
    backgroundColor: colors.surface,
    paddingBlock: spacing.xs,
    paddingInlineEnd: spacing.md,
    textAlign: 'start',
    verticalAlign: 'bottom',
    color: colors.muted,
    fontWeight: typography.mediumWeight,
    whiteSpace: 'nowrap',
  },
  groupHead: {
    paddingBlock: spacing.xxs,
    paddingInline: spacing.xs,
    textAlign: 'center',
    color: colors.ink,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontWeight: typography.mediumWeight,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    whiteSpace: 'nowrap',
  },
  groupDivider: { paddingInlineStart: spacing.sm },
  columnHead: {
    paddingBlock: spacing.xs,
    paddingInline: spacing.xs,
    textAlign: 'center',
    verticalAlign: 'bottom',
    color: colors.muted,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontWeight: typography.regularWeight,
    whiteSpace: 'nowrap',
  },
  columnHeadCompact: { paddingInline: spacing.xxs, fontSize: '11px' },
  subLabelHead: {
    paddingBlock: spacing.xs,
    paddingInline: spacing.xs,
    textAlign: 'center',
    verticalAlign: 'bottom',
    color: colors.muted,
    fontSize: '11px',
    lineHeight: typography.captionLineHeight,
    fontWeight: typography.mediumWeight,
    whiteSpace: 'nowrap',
  },
  summaryHead: {
    paddingBlock: spacing.xs,
    paddingInlineStart: spacing.md,
    textAlign: 'end',
    verticalAlign: 'bottom',
    color: colors.muted,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontWeight: typography.mediumWeight,
    whiteSpace: 'nowrap',
  },
  summaryHeadCompact: { paddingInlineStart: spacing.sm },
  rowHead: {
    position: 'sticky',
    insetInlineStart: 0,
    zIndex: layers.sticky,
    backgroundColor: colors.surface,
    paddingBlockStart: spacing.xs,
    paddingBlockEnd: spacing.xs,
    paddingInlineEnd: spacing.md,
    textAlign: 'start',
    verticalAlign: 'middle',
    fontWeight: typography.regularWeight,
    whiteSpace: 'nowrap',
    maxWidth: 220,
  },
  rowHeadCompact: { paddingInlineEnd: spacing.sm, maxWidth: 180 },
  rowGroupDivider: {
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    paddingBlockStart: spacing.xs,
  },
  subLabelCell: {
    backgroundColor: colors.surface,
    paddingBlockStart: 0,
    paddingBlockEnd: 0,
    paddingInlineStart: spacing.xs,
    paddingInlineEnd: spacing.xs,
    textAlign: 'center',
    verticalAlign: 'middle',
    fontFamily: typography.monoFamily,
    fontSize: '11px',
    lineHeight: 1,
    fontWeight: typography.mediumWeight,
    color: colors.muted,
    whiteSpace: 'nowrap',
  },
  rowLabelWrap: { display: 'flex', flexDirection: 'column', minWidth: 0 },
  rowLabel: {
    color: colors.ink,
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
    fontWeight: typography.mediumWeight,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  rowLabelCompact: { fontSize: typography.captionSize, lineHeight: typography.captionLineHeight },
  rowSecondary: {
    color: colors.muted,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  gridCell: {
    paddingBlockStart: 0,
    paddingBlockEnd: 0,
    paddingInlineStart: 1,
    paddingInlineEnd: 1,
    textAlign: 'center',
    verticalAlign: 'middle',
  },
  summaryCell: {
    paddingBlockStart: spacing.xs,
    paddingBlockEnd: spacing.xs,
    paddingInlineStart: spacing.md,
    textAlign: 'end',
    verticalAlign: 'middle',
    fontFamily: typography.monoFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontVariantNumeric: 'tabular-nums',
    color: colors.muted,
    whiteSpace: 'nowrap',
  },
  summaryCellCompact: { paddingInlineStart: spacing.sm, fontSize: '11px' },
  summaryCellStrong: { color: colors.ink, fontWeight: typography.mediumWeight },
  subSummaryCell: {
    paddingBlockStart: 0,
    paddingBlockEnd: 0,
    paddingInlineStart: spacing.sm,
    textAlign: 'end',
    verticalAlign: 'middle',
    fontFamily: typography.monoFamily,
    fontSize: '11px',
    lineHeight: 1,
    fontVariantNumeric: 'tabular-nums',
    color: colors.muted,
    whiteSpace: 'nowrap',
  },
  tile: {
    'position': 'relative',
    'display': 'flex',
    'alignItems': 'center',
    'justifyContent': 'center',
    'boxSizing': 'border-box',
    'width': '100%',
    'minWidth': { default: 44, [conditions.coarsePointer]: controls.coarseTarget },
    'height': { default: 32, [conditions.coarsePointer]: controls.coarseTarget },
    'paddingInline': spacing.xs,
    'margin': 0,
    'borderWidth': 1,
    'borderStyle': 'solid',
    'borderColor': colors.line,
    'borderRadius': radii.sm,
    'backgroundColor': colors.surface,
    'color': colors.ink,
    'textDecoration': 'none',
    'fontFamily': typography.monoFamily,
    'fontSize': typography.captionSize,
    'lineHeight': 1,
    'fontWeight': typography.mediumWeight,
    'fontVariantNumeric': 'tabular-nums',
    'cursor': 'default',
    'overflow': 'hidden',
    'transitionProperty': 'border-color, background-color, box-shadow',
    'transitionDuration': { default: motion.duration, [conditions.reducedMotion]: '0ms' },
    'transitionTimingFunction': motion.easing,
    'outlineStyle': 'none',
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: 1,
    },
  },
  tileNumeric: { minWidth: { default: 56, [conditions.coarsePointer]: controls.coarseTarget } },
  tileCompact: {
    minWidth: { default: 36, [conditions.coarsePointer]: controls.coarseTarget },
    height: { default: 24, [conditions.coarsePointer]: controls.coarseTarget },
    paddingInline: spacing.xxs,
    fontSize: '11px',
  },
  tileCompactGrouped: { height: { default: 22, [conditions.coarsePointer]: controls.coarseTarget } },
  tileNumericCompact: {
    minWidth: { default: 44, [conditions.coarsePointer]: controls.coarseTarget },
    height: { default: 30, [conditions.coarsePointer]: controls.coarseTarget },
    paddingInline: spacing.xxs,
    fontSize: '11px',
  },
  tileInteractive: { 'cursor': 'pointer', ':hover': { borderColor: colors.ink } },
  tileSelected: { borderColor: colors.ink, boxShadow: `inset 0 0 0 1px ${colors.ink}` },
  tileQueued: {
    backgroundColor: colors.canvas,
    borderColor: colors.line,
    color: colors.faint,
    fontWeight: typography.regularWeight,
  },
  tileRunning: {
    backgroundColor: `color-mix(in srgb, ${chartColors.series1} 10%, ${colors.surface})`,
    borderColor: `color-mix(in srgb, ${chartColors.series1} 40%, ${colors.line})`,
    color: chartColors.series1,
  },
  tileRetrying: {
    backgroundColor: colors.warningSoft,
    borderColor: `color-mix(in srgb, ${colors.warning} 45%, ${colors.line})`,
    color: colors.warning,
  },
  tileOutcomePositive: {
    backgroundColor: colors.accentSoft,
    borderColor: `color-mix(in srgb, ${colors.accent} 32%, ${colors.line})`,
    color: colors.accent,
    fontWeight: typography.strongWeight,
  },
  tileOutcomeNegative: {
    // Subdued negative tint keeps competitive losses visually calm and distinct from execution failures.
    backgroundColor: `color-mix(in srgb, ${colors.danger} 7%, ${colors.surface})`,
    borderColor: `color-mix(in srgb, ${colors.danger} 22%, ${colors.line})`,
    color: `color-mix(in srgb, ${colors.danger} 78%, ${colors.muted})`,
    fontWeight: typography.mediumWeight,
  },
  tileOutcomeNeutral: {
    backgroundColor: colors.canvas,
    borderColor: colors.line,
    color: colors.muted,
    fontWeight: typography.mediumWeight,
  },
  tileOutcomeWarning: {
    backgroundColor: colors.warningSoft,
    borderColor: `color-mix(in srgb, ${colors.warning} 34%, ${colors.line})`,
    color: colors.warning,
    fontWeight: typography.strongWeight,
  },
  tileOutcomeAccent: {
    backgroundColor: `color-mix(in srgb, ${chartColors.series1} 12%, ${colors.surface})`,
    borderColor: `color-mix(in srgb, ${chartColors.series1} 36%, ${colors.line})`,
    color: chartColors.series1,
    fontWeight: typography.strongWeight,
  },
  tileNumericComplete: {
    borderColor: `color-mix(in srgb, ${chartColors.series1} 28%, ${colors.line})`,
    color: colors.ink,
    fontWeight: typography.mediumWeight,
  },
  tileNumericDivergingPositive: {
    borderColor: `color-mix(in srgb, ${chartColors.positive} 32%, ${colors.line})`,
    color: colors.ink,
    fontWeight: typography.mediumWeight,
  },
  tileNumericDivergingNegative: {
    borderColor: `color-mix(in srgb, ${chartColors.negative} 32%, ${colors.line})`,
    color: colors.ink,
    fontWeight: typography.mediumWeight,
  },
  tileNumericDivergingNeutral: { borderColor: colors.line, color: colors.ink, fontWeight: typography.mediumWeight },
  tileNumericFill: (backgroundColor: string) => ({ backgroundColor }),
  tileCompleteGeneric: {
    backgroundColor: colors.accentSoft,
    borderColor: `color-mix(in srgb, ${colors.accent} 28%, ${colors.line})`,
    color: colors.accent,
  },
  tileFailed: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.danger,
    color: colors.danger,
    fontWeight: typography.boldWeight,
    boxShadow: `inset 2px 0 0 ${colors.danger}`,
  },
  tileMuted: {
    backgroundColor: colors.surface,
    borderStyle: 'dashed',
    borderColor: colors.line,
    color: colors.faint,
    fontWeight: typography.regularWeight,
  },
  glyphRunning: {
    animationName: { default: activePulse, [conditions.reducedMotion]: 'none' },
    animationDuration: '1800ms',
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: 'infinite',
  },
  progressTrack: {
    position: 'absolute',
    insetInlineStart: 0,
    insetInlineEnd: 0,
    insetBlockEnd: 0,
    height: 2,
    backgroundColor: `color-mix(in srgb, ${colors.line} 70%, transparent)`,
    pointerEvents: 'none',
  },
  progressBar: {
    height: '100%',
    transitionProperty: 'width',
    transitionDuration: { default: motion.duration, [conditions.reducedMotion]: '0ms' },
    transitionTimingFunction: motion.easing,
  },
  progressBarRunning: { backgroundColor: chartColors.series1 },
  progressBarRetrying: { backgroundColor: colors.warning },
  progressWidth: (width: string) => ({ width }),
  healthBadge: {
    position: 'absolute',
    insetBlockStart: 2,
    insetInlineEnd: 3,
    fontFamily: typography.monoFamily,
    fontSize: '9px',
    lineHeight: 1,
    fontWeight: typography.boldWeight,
    pointerEvents: 'none',
  },
  healthWarning: { color: colors.warning },
  healthStale: { color: colors.muted },
  footer: { display: 'flex', flexDirection: 'column', gap: spacing.xs, minWidth: 0 },
  legend: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.md,
    rowGap: spacing.xs,
    minHeight: typography.captionLineHeight,
    margin: 0,
    padding: 0,
    listStyle: 'none',
    color: colors.muted,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
  },
  legendItem: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs },
  legendSwatch: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxSizing: 'border-box',
    minWidth: 16,
    height: 16,
    paddingInline: spacing.xxs,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    fontFamily: typography.monoFamily,
    fontSize: '10px',
    lineHeight: 1,
    fontWeight: typography.strongWeight,
  },
  legendSwatchNumeric: {
    backgroundColor: `color-mix(in srgb, ${chartColors.series1} 22%, ${colors.surface})`,
    borderColor: `color-mix(in srgb, ${chartColors.series1} 36%, ${colors.line})`,
    color: colors.ink,
  },
  legendSwatchDivergingPositive: {
    backgroundColor: `color-mix(in srgb, ${chartColors.positive} 26%, ${colors.surface})`,
    borderColor: `color-mix(in srgb, ${chartColors.positive} 40%, ${colors.line})`,
    color: colors.ink,
  },
  legendSwatchDivergingNegative: {
    backgroundColor: `color-mix(in srgb, ${chartColors.negative} 26%, ${colors.surface})`,
    borderColor: `color-mix(in srgb, ${chartColors.negative} 40%, ${colors.line})`,
    color: colors.ink,
  },
  legendSwatchHealthWarning: {
    backgroundColor: colors.warningSoft,
    borderColor: `color-mix(in srgb, ${colors.warning} 34%, ${colors.line})`,
    color: colors.warning,
  },
  legendSwatchHealthStale: { backgroundColor: colors.canvas, borderColor: colors.line, color: colors.muted },
});

const lifecycleText: Readonly<Record<StatusMatrixLifecycle, string>> = {
  queued: 'Queued',
  running: 'Running',
  retrying: 'Retrying',
  complete: 'Complete',
  failed: 'Failed',
  canceled: 'Canceled',
  skipped: 'Skipped',
  unavailable: 'Unavailable',
};

const healthText: Readonly<Record<StatusMatrixHealth, string>> = { warning: 'Warning', stale: 'Stale' };

function cellSlotKey(sectionId: string, rowId: string, columnId: string): string {
  return `${sectionId}\0${rowId}\0${columnId}`;
}

function deduplicateById<T extends { readonly id: string }>(items: readonly T[]): readonly T[] {
  const seen = new Set<string>();
  const unique: T[] = [];

  for (const item of items) {
    if (seen.has(item.id)) {
      continue;
    }

    seen.add(item.id);
    unique.push(item);
  }

  return unique;
}

function sanitizeSections(sections: readonly StatusMatrixSection[]): readonly StatusMatrixSection[] {
  return deduplicateById(sections).map((section) => ({
    ...section,
    rows: deduplicateById(section.rows),
    columns: deduplicateById(section.columns),
  }));
}

function clampProgressPercent(progress: StatusMatrixCell['progress']): number | undefined {
  if (
    progress === undefined ||
    !Number.isFinite(progress.max) ||
    progress.max <= 0 ||
    !Number.isFinite(progress.value)
  ) {
    return undefined;
  }

  return (Math.min(Math.max(progress.value, 0), progress.max) / progress.max) * 100;
}

const DIVERGING_MIX_MAX = 38;
const DIVERGING_SPAN_FLOOR = 0.05;

function numericFillColor(value: number, domain: readonly [number, number]): string {
  const [min, max] = domain;
  const span = max - min;
  const ratio =
    Number.isFinite(span) && span > 0 && Number.isFinite(value) ? Math.min(Math.max((value - min) / span, 0), 1) : 0;
  // Minimum 6% tint keeps a completed 0.0% score visually distinct from a queued cell.
  const share = Math.round(6 + ratio * 28);

  return `color-mix(in srgb, ${chartColors.series1} ${share}%, ${colors.surface})`;
}

function resolveNumericScaleStyle(
  value: number,
  section: StatusMatrixSection,
  row: StatusMatrixRow,
): { readonly numericFill?: string | undefined; readonly numericTone: NumericTone } {
  const scale = row.numericScale ?? section.numericScale;

  if (scale !== undefined) {
    if (!Number.isFinite(scale.baseline) || !Number.isFinite(scale.min) || !Number.isFinite(scale.max)) {
      return { numericTone: 'sequential' };
    }

    const palette = scale.palette ?? 'diverging';

    if (palette === 'diverging') {
      const delta = value - scale.baseline;

      if (Math.abs(delta) < 1e-9) {
        return { numericFill: colors.surface, numericTone: 'diverging-neutral' };
      }

      const halfSpan = Math.max(scale.max - scale.baseline, scale.baseline - scale.min, DIVERGING_SPAN_FLOOR);
      const ratio = Math.min(Math.abs(delta) / halfSpan, 1);
      const share = Math.round(ratio * DIVERGING_MIX_MAX);
      const hue = delta > 0 ? chartColors.positive : chartColors.negative;

      return {
        numericFill: `color-mix(in srgb, ${hue} ${share}%, ${colors.surface})`,
        numericTone: delta > 0 ? 'diverging-positive' : 'diverging-negative',
      };
    }

    return { numericFill: numericFillColor(value, [scale.min, scale.max]), numericTone: 'sequential' };
  }

  const domain = section.domain ?? DEFAULT_DOMAIN;

  return { numericFill: numericFillColor(value, domain), numericTone: 'sequential' };
}

function resolveCellPresentation(
  cell: StatusMatrixCell | undefined,
  section: StatusMatrixSection,
  row: StatusMatrixRow,
  outcomes: Readonly<Record<string, StatusMatrixOutcome>> | undefined,
  locale: string,
): ResolvedCellPresentation {
  if (cell === undefined) {
    return { glyph: '—', statusText: lifecycleText.unavailable, kind: 'muted' };
  }

  switch (cell.lifecycle) {
    case 'queued':
      return { glyph: '○', statusText: lifecycleText.queued, kind: 'queued' };
    case 'running': {
      const progressPercent = clampProgressPercent(cell.progress);
      const statusText =
        progressPercent !== undefined
          ? `${lifecycleText.running} (${Math.round(progressPercent)}%)`
          : lifecycleText.running;

      return { glyph: '●', statusText, kind: 'running', progressPercent };
    }
    case 'retrying': {
      const progressPercent = clampProgressPercent(cell.progress);
      const statusText =
        progressPercent !== undefined
          ? `${lifecycleText.retrying} (${Math.round(progressPercent)}%)`
          : lifecycleText.retrying;

      return { glyph: '↻', statusText, kind: 'retrying', progressPercent };
    }
    case 'failed':
      return { glyph: '×', statusText: lifecycleText.failed, kind: 'failed' };
    case 'canceled':
    case 'skipped':
    case 'unavailable':
      return { glyph: '—', statusText: lifecycleText[cell.lifecycle], kind: 'muted' };
    case 'complete': {
      if (cell.result === undefined) {
        return { glyph: '✓', statusText: lifecycleText.complete, kind: 'complete-generic' };
      }

      if (cell.result.kind === 'numeric') {
        if (!Number.isFinite(cell.result.value)) {
          return { glyph: '—', statusText: lifecycleText.unavailable, kind: 'muted' };
        }

        const formatted = formatValue({
          value: cell.result.value,
          locale,
          format: section.valueFormat ?? DEFAULT_NUMERIC_FORMAT,
        });
        const { numericFill, numericTone } = resolveNumericScaleStyle(cell.result.value, section, row);

        return { glyph: formatted, statusText: formatted, kind: 'numeric', numericFill, numericTone };
      }

      const outcome =
        outcomes !== undefined && Object.hasOwn(outcomes, cell.result.outcomeId)
          ? outcomes[cell.result.outcomeId]
          : undefined;
      const shortLabel = cell.result.label ?? outcome?.shortLabel ?? cell.result.outcomeId;
      const fullLabel = outcome?.label ?? cell.result.label ?? cell.result.outcomeId;
      const tone = outcome?.tone ?? 'neutral';

      return { glyph: shortLabel, statusText: fullLabel, kind: `outcome-${tone}` };
    }
  }
}

function tileStyleForKind(presentation: ResolvedCellPresentation): stylex.StyleXStyles {
  switch (presentation.kind) {
    case 'queued':
      return styles.tileQueued;
    case 'running':
      return styles.tileRunning;
    case 'retrying':
      return styles.tileRetrying;
    case 'outcome-positive':
      return styles.tileOutcomePositive;
    case 'outcome-negative':
      return styles.tileOutcomeNegative;
    case 'outcome-neutral':
      return styles.tileOutcomeNeutral;
    case 'outcome-warning':
      return styles.tileOutcomeWarning;
    case 'outcome-accent':
      return styles.tileOutcomeAccent;
    case 'numeric':
      switch (presentation.numericTone) {
        case 'diverging-positive':
          return styles.tileNumericDivergingPositive;
        case 'diverging-negative':
          return styles.tileNumericDivergingNegative;
        case 'diverging-neutral':
          return styles.tileNumericDivergingNeutral;
        default:
          return styles.tileNumericComplete;
      }
    case 'complete-generic':
      return styles.tileCompleteGeneric;
    case 'failed':
      return styles.tileFailed;
    case 'muted':
      return styles.tileMuted;
  }
}

function legendStyleForSwatch(swatch: LegendEntry['swatch']): stylex.StyleXStyles {
  switch (swatch) {
    case 'queued':
      return styles.tileQueued;
    case 'running':
      return styles.tileRunning;
    case 'retrying':
      return styles.tileRetrying;
    case 'outcome-positive':
      return styles.tileOutcomePositive;
    case 'outcome-negative':
      return styles.tileOutcomeNegative;
    case 'outcome-neutral':
      return styles.tileOutcomeNeutral;
    case 'outcome-warning':
      return styles.tileOutcomeWarning;
    case 'outcome-accent':
      return styles.tileOutcomeAccent;
    case 'numeric':
      return styles.legendSwatchNumeric;
    case 'numeric-diverging-positive':
      return styles.legendSwatchDivergingPositive;
    case 'numeric-diverging-negative':
      return styles.legendSwatchDivergingNegative;
    case 'failed':
      return styles.tileFailed;
    case 'muted':
      return styles.tileMuted;
    case 'health-warning':
      return styles.legendSwatchHealthWarning;
    case 'health-stale':
      return styles.legendSwatchHealthStale;
  }
}

interface RowGroupRun {
  readonly key: string;
  readonly start: number;
  readonly length: number;
  readonly isMultiRowGroup: boolean;
}

function buildRowGroupMeta(rows: readonly StatusMatrixRow[]): {
  readonly entries: readonly RowGroupEntry[];
  readonly runs: readonly RowGroupRun[];
  readonly hasAnyRowGroups: boolean;
} {
  const rawRuns: Array<{ readonly groupId: string | null; readonly start: number; readonly length: number }> = [];

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];

    if (row === undefined) {
      continue;
    }

    const gid = row.groupId !== undefined && row.groupId.length > 0 ? row.groupId : null;
    const prev = rawRuns.at(-1);

    if (prev !== undefined && gid !== null && prev.groupId === gid) {
      rawRuns[rawRuns.length - 1] = { ...prev, length: prev.length + 1 };
    } else {
      rawRuns.push({ groupId: gid, start: index, length: 1 });
    }
  }

  const hasAnyRowGroups = rawRuns.some((run) => run.length > 1);
  const entries: RowGroupEntry[] = [];
  const runs: RowGroupRun[] = [];

  for (const run of rawRuns) {
    const firstRow = rows[run.start];

    if (firstRow === undefined) {
      continue;
    }

    const groupSlice = rows.slice(run.start, run.start + run.length);
    const displayGroupLabel =
      groupSlice.find((item) => item.groupLabel !== undefined && item.groupLabel.length > 0)?.groupLabel ??
      firstRow.label;
    const displayGroupSecondary =
      groupSlice.find((item) => item.groupSecondary !== undefined && item.groupSecondary.length > 0)?.groupSecondary ??
      firstRow.secondary;
    const displayGroupSummary = groupSlice.find(
      (item) => item.groupSummary !== undefined && item.groupSummary.length > 0,
    )?.groupSummary;

    runs.push({
      key: run.groupId !== null ? `${run.groupId}-${run.start}` : `row-${firstRow.id}-${run.start}`,
      start: run.start,
      length: run.length,
      isMultiRowGroup: run.length > 1,
    });

    for (let offset = 0; offset < run.length; offset += 1) {
      const rowIndex = run.start + offset;
      const isGroupStart = offset === 0;

      entries[rowIndex] = {
        groupId: run.groupId,
        groupStartIndex: run.start,
        groupSpan: run.length,
        isGroupStart,
        isGroupedSubRow: run.length > 1,
        hasGroupBoundaryAbove: hasAnyRowGroups && rowIndex > 0 && isGroupStart,
        displayGroupLabel,
        displayGroupSecondary,
        displayGroupSummary,
      };
    }
  }

  return { entries, runs, hasAnyRowGroups };
}

function resolveAccessibleRowLabel(row: StatusMatrixRow, groupEntry: RowGroupEntry | undefined): string {
  const baseLabel = groupEntry !== undefined && groupEntry.isGroupedSubRow ? groupEntry.displayGroupLabel : row.label;

  if (row.groupLabel !== undefined && row.label !== row.groupLabel) {
    return row.label;
  }

  if (row.subLabel !== undefined && row.subLabel.length > 0 && !baseLabel.includes(row.subLabel)) {
    return `${baseLabel} · ${row.subLabel}`;
  }

  return row.label;
}

function buildColumnGroupSpans(section: StatusMatrixSection): {
  readonly spans: readonly ColumnGroupSpan[];
  readonly groupStartColumnIds: ReadonlySet<string>;
} {
  const groups = section.columnGroups;

  if (groups === undefined || groups.length === 0) {
    return { spans: [], groupStartColumnIds: new Set() };
  }

  const groupByColumn = new Map<string, StatusMatrixColumnGroup>();

  for (const group of groups) {
    for (const columnId of group.columnIds) {
      groupByColumn.set(columnId, group);
    }
  }

  const spans: ColumnGroupSpan[] = [];
  const groupStartColumnIds = new Set<string>();
  let previousGroupId: string | null = null;

  for (let index = 0; index < section.columns.length; index += 1) {
    const column = section.columns[index];

    if (column === undefined) {
      continue;
    }

    const group = groupByColumn.get(column.id) ?? null;
    const groupId = group?.id ?? null;
    const lastSpan = spans.at(-1);

    if (lastSpan !== undefined && groupId !== null && groupId === previousGroupId) {
      spans[spans.length - 1] = { ...lastSpan, span: lastSpan.span + 1 };
      continue;
    }

    const isGroupStart = index > 0 && groupId !== null && groupId !== previousGroupId;

    if (isGroupStart) {
      groupStartColumnIds.add(column.id);
    }

    spans.push({
      key: groupId !== null ? `${groupId}-${index}` : `ungrouped-${column.id}`,
      label: group?.label ?? null,
      span: 1,
      isGroupStart,
    });
    previousGroupId = groupId;
  }

  return { spans, groupStartColumnIds };
}

function isDivergingScale(scale: StatusMatrixNumericScale | undefined): boolean {
  return scale !== undefined && (scale.palette ?? 'diverging') === 'diverging';
}

function buildLegendEntries(
  sections: readonly StatusMatrixSection[],
  cells: readonly StatusMatrixCell[],
  outcomes: Readonly<Record<string, StatusMatrixOutcome>> | undefined,
): readonly LegendEntry[] {
  const entries: LegendEntry[] = [];
  const seen = new Set<string>();

  function add(entry: LegendEntry): void {
    if (seen.has(entry.key)) {
      return;
    }

    seen.add(entry.key);
    entries.push(entry);
  }

  const presentOutcomes = new Set<string>();
  const hasDivergingScale = sections.some(
    (section) =>
      isDivergingScale(section.numericScale) || section.rows.some((row) => isDivergingScale(row.numericScale)),
  );
  const hasDeclaredNumeric = sections.some((section) => section.valueFormat !== undefined);
  let hasNumeric = hasDeclaredNumeric;
  let hasQueued = false;
  let hasRunning = false;
  let hasRetrying = false;
  let hasFailed = false;
  let hasCanceled = false;
  let hasSkipped = false;
  let hasUnavailable = false;
  let hasWarning = false;
  let hasStale = false;

  for (const cell of cells) {
    if (cell.health === 'warning') {
      hasWarning = true;
    } else if (cell.health === 'stale') {
      hasStale = true;
    }

    switch (cell.lifecycle) {
      case 'complete':
        if (cell.result?.kind === 'outcome') {
          presentOutcomes.add(cell.result.outcomeId);
        } else if (cell.result?.kind === 'numeric') {
          hasNumeric = true;
        }
        break;
      case 'queued':
        hasQueued = true;
        break;
      case 'running':
        hasRunning = true;
        break;
      case 'retrying':
        hasRetrying = true;
        break;
      case 'failed':
        hasFailed = true;
        break;
      case 'canceled':
        hasCanceled = true;
        break;
      case 'skipped':
        hasSkipped = true;
        break;
      case 'unavailable':
        hasUnavailable = true;
        break;
    }
  }

  const hasNonTerminal = hasQueued || hasRunning || hasRetrying;

  if (outcomes !== undefined) {
    for (const [outcomeId, outcome] of Object.entries(outcomes)) {
      add({
        key: `outcome-${outcomeId}`,
        label: outcome.label,
        glyph: outcome.shortLabel,
        swatch: `outcome-${outcome.tone}`,
      });
    }
  }

  for (const outcomeId of presentOutcomes) {
    if (outcomes === undefined || !Object.hasOwn(outcomes, outcomeId)) {
      add({ key: `outcome-${outcomeId}`, label: outcomeId, glyph: outcomeId, swatch: 'outcome-neutral' });
    }
  }

  if (hasDivergingScale) {
    add({
      key: 'numeric-diverging-positive',
      label: 'Above baseline',
      glyph: '+',
      swatch: 'numeric-diverging-positive',
    });
    add({
      key: 'numeric-diverging-negative',
      label: 'Below baseline',
      glyph: '−',
      swatch: 'numeric-diverging-negative',
    });
  } else if (hasNumeric) {
    add({ key: 'numeric', label: 'Score', glyph: '#', swatch: 'numeric' });
  }

  // Show active lifecycle swatches while any cell is non-terminal or actually carries that state.
  if (hasNonTerminal) {
    add({ key: 'running', label: 'Running', glyph: '●', swatch: 'running' });
  }

  if (hasRetrying) {
    add({ key: 'retrying', label: 'Retrying', glyph: '↻', swatch: 'retrying' });
  }

  if (hasNonTerminal) {
    add({ key: 'queued', label: 'Queued', glyph: '○', swatch: 'queued' });
  }

  if (hasNonTerminal || hasFailed) {
    add({ key: 'failed', label: 'Failed', glyph: '×', swatch: 'failed' });
  }

  if (hasCanceled) {
    add({ key: 'canceled', label: 'Canceled', glyph: '—', swatch: 'muted' });
  }

  if (hasSkipped) {
    add({ key: 'skipped', label: 'Skipped', glyph: '—', swatch: 'muted' });
  }

  if (hasUnavailable) {
    add({ key: 'unavailable', label: 'Unavailable', glyph: '—', swatch: 'muted' });
  }

  if (hasWarning) {
    add({ key: 'health-warning', label: 'Warning', glyph: '!', swatch: 'health-warning' });
  }

  if (hasStale) {
    add({ key: 'health-stale', label: 'Stale', glyph: '!', swatch: 'health-stale' });
  }

  return entries;
}

/**
 * Resolves roving keyboard navigation across one or more status matrix sections.
 */
export function resolveStatusMatrixNavigation(
  shapes: readonly SectionGridShape[],
  current: StatusMatrixCoordinate,
  key: string,
  isBoundaryModifier = false,
): StatusMatrixCoordinate | null {
  const currentShape = shapes[current.sectionIndex];

  if (currentShape === undefined || currentShape.rowCount === 0 || currentShape.columnCount === 0) {
    return null;
  }

  switch (key) {
    case 'ArrowRight':
      return {
        sectionIndex: current.sectionIndex,
        rowIndex: current.rowIndex,
        columnIndex: Math.min(current.columnIndex + 1, currentShape.columnCount - 1),
      };
    case 'ArrowLeft':
      return {
        sectionIndex: current.sectionIndex,
        rowIndex: current.rowIndex,
        columnIndex: Math.max(current.columnIndex - 1, 0),
      };
    case 'ArrowDown': {
      if (current.rowIndex + 1 < currentShape.rowCount) {
        return { sectionIndex: current.sectionIndex, rowIndex: current.rowIndex + 1, columnIndex: current.columnIndex };
      }

      for (let nextSection = current.sectionIndex + 1; nextSection < shapes.length; nextSection += 1) {
        const shape = shapes[nextSection];

        if (shape !== undefined && shape.rowCount > 0 && shape.columnCount > 0) {
          return {
            sectionIndex: nextSection,
            rowIndex: 0,
            columnIndex: Math.min(current.columnIndex, shape.columnCount - 1),
          };
        }
      }

      return current;
    }
    case 'ArrowUp': {
      if (current.rowIndex > 0) {
        return { sectionIndex: current.sectionIndex, rowIndex: current.rowIndex - 1, columnIndex: current.columnIndex };
      }

      for (let prevSection = current.sectionIndex - 1; prevSection >= 0; prevSection -= 1) {
        const shape = shapes[prevSection];

        if (shape !== undefined && shape.rowCount > 0 && shape.columnCount > 0) {
          return {
            sectionIndex: prevSection,
            rowIndex: shape.rowCount - 1,
            columnIndex: Math.min(current.columnIndex, shape.columnCount - 1),
          };
        }
      }

      return current;
    }
    case 'Home': {
      if (!isBoundaryModifier) {
        return { sectionIndex: current.sectionIndex, rowIndex: current.rowIndex, columnIndex: 0 };
      }

      const firstSection = shapes.findIndex((shape) => shape.rowCount > 0 && shape.columnCount > 0);

      if (firstSection === -1) {
        return null;
      }

      return { sectionIndex: firstSection, rowIndex: 0, columnIndex: 0 };
    }
    case 'End': {
      if (!isBoundaryModifier) {
        return {
          sectionIndex: current.sectionIndex,
          rowIndex: current.rowIndex,
          columnIndex: currentShape.columnCount - 1,
        };
      }

      for (let index = shapes.length - 1; index >= 0; index -= 1) {
        const shape = shapes[index];

        if (shape !== undefined && shape.rowCount > 0 && shape.columnCount > 0) {
          return { sectionIndex: index, rowIndex: shape.rowCount - 1, columnIndex: shape.columnCount - 1 };
        }
      }

      return null;
    }
    default:
      return null;
  }
}

function buildReadoutLine(args: {
  readonly rowLabel: string;
  readonly columnLabel: string;
  readonly statusText: string;
  readonly health: StatusMatrixHealth | undefined;
  readonly detail: string | undefined;
}): string {
  const parts = [args.rowLabel, args.columnLabel, args.statusText];

  if (args.health !== undefined) {
    parts.push(healthText[args.health]);
  }

  if (args.detail !== undefined && args.detail.length > 0) {
    parts.push(args.detail);
  }

  return parts.join(' · ');
}

type StatusMatrixPrimitiveOptions = {
  readonly selected: string | null;
  readonly onSelectedChange: ((cellId: string | null, details: StatusMatrixSelectDetails) => void) | undefined;
  readonly shapes: ReadonlyArray<SectionGridShape>;
  readonly slotKeysByCoordinate: ReadonlyArray<ReadonlyArray<ReadonlyArray<string>>>;
  readonly readouts: ReadonlyMap<string, string>;
  readonly items: ReadonlyArray<{ readonly value: string; readonly label: string }>;
  readonly firstSlot: string | null;
  readonly selectedSlot: string | null;
};

type StatusMatrixPrimitiveState = {
  readonly selected: string | null;
  readonly focusedSlot: string | null;
  readonly hoveredSlot: string | null;
};

const statusMatrixPrimitive = definePrimitive({
  name: 'status-matrix',
  options: {
    selected: 'value',
    onSelectedChange: 'callback',
    shapes: 'value',
    slotKeysByCoordinate: 'value',
    readouts: 'value',
    items: 'list',
    firstSlot: 'value',
    selectedSlot: 'value',
  },
  controlled: ['selected'],
  state: (options: StatusMatrixPrimitiveOptions): StatusMatrixPrimitiveState => ({
    selected: options.selected,
    focusedSlot: null,
    hoveredSlot: null,
  }),
  sync: (options) => ({ selected: options.selected }),
  api: (context) => {
    const change = createChange(context);
    const cellElements = new Map<string, HTMLElement>();

    function activeTabStop(state: StatusMatrixPrimitiveState): string | null {
      const { readouts, selectedSlot, firstSlot } = context.options();

      if (state.focusedSlot !== null && readouts.has(state.focusedSlot)) {
        return state.focusedSlot;
      }

      return selectedSlot ?? firstSlot;
    }

    function activeReadout(state: StatusMatrixPrimitiveState): string {
      const { readouts, selectedSlot } = context.options();
      const slot =
        state.hoveredSlot !== null && readouts.has(state.hoveredSlot)
          ? state.hoveredSlot
          : state.focusedSlot !== null && readouts.has(state.focusedSlot)
            ? state.focusedSlot
            : selectedSlot;

      return slot !== null ? (readouts.get(slot) ?? '') : '';
    }

    function select(
      cellId: string | null,
      details?: { readonly reason?: StatusMatrixSelectReason; readonly event?: Event },
    ): boolean {
      const reason: StatusMatrixSelectReason = details?.reason ?? 'imperative';

      return change('selected', cellId, details?.event !== undefined ? { reason, event: details.event } : { reason });
    }

    return {
      activeTabStop,
      activeReadout,
      select,
      items: () => context.options().items,
      focusSlot(slotKey: string): void {
        if (context.store.get().focusedSlot !== slotKey) {
          context.store.set({ focusedSlot: slotKey });
        }
      },
      hoverSlot(slotKey: string): void {
        if (context.store.get().hoveredSlot !== slotKey) {
          context.store.set({ hoveredSlot: slotKey });
        }
      },
      leaveSlot(slotKey: string): void {
        if (context.store.get().hoveredSlot === slotKey) {
          context.store.set({ hoveredSlot: null });
        }
      },
      toggleCell(cellId: string, event?: Event): boolean {
        const nextId = context.store.get().selected === cellId ? null : cellId;

        return select(nextId, { reason: 'item-press', ...(event !== undefined && { event }) });
      },
      activateLink(cellId: string, event?: Event): boolean {
        return select(cellId, { reason: 'link-press', ...(event !== undefined && { event }) });
      },
      bindCell(slotKey: string, element: HTMLElement): () => void {
        cellElements.set(slotKey, element);

        return () => {
          if (cellElements.get(slotKey) === element) {
            cellElements.delete(slotKey);
          }
        };
      },
      keydown(event: KeyboardEvent, coordinate: StatusMatrixCoordinate): void {
        if (event.key === 'Escape') {
          if (context.options().onSelectedChange !== undefined && context.store.get().selected !== null) {
            event.preventDefault();
            select(null, { reason: 'escape-key', event });
          }

          return;
        }

        if (!NAVIGATION_KEYS.has(event.key)) {
          return;
        }

        const { shapes, slotKeysByCoordinate } = context.options();
        const next = resolveStatusMatrixNavigation(shapes, coordinate, event.key, event.ctrlKey || event.metaKey);

        if (next === null) {
          return;
        }

        const targetKey = slotKeysByCoordinate[next.sectionIndex]?.[next.rowIndex]?.[next.columnIndex];

        if (targetKey === undefined) {
          return;
        }

        event.preventDefault();
        context.store.set({ focusedSlot: targetKey });
        cellElements.get(targetKey)?.focus();
      },
    };
  },
  slots: (slot) => ({
    root: slot<{ readonly density: string }>({
      props: { density: 'string' },
      attrs: (_state, { props }) => ({ 'data-mechane-status-matrix': '', 'data-density': props.density }),
    }),
    readout: slot<object, { readonly text: string }>({
      state: (state, { api }) => ({ text: api.activeReadout(state) }),
    }),
    cell: slot<{
      readonly slotKey: string;
      readonly sectionIndex: number;
      readonly rowIndex: number;
      readonly columnIndex: number;
      readonly isLink: boolean;
      readonly isSelectable: boolean;
      readonly cellId: string;
    }>({
      props: {
        slotKey: 'string',
        sectionIndex: 'number',
        rowIndex: 'number',
        columnIndex: 'number',
        isLink: 'boolean',
        isSelectable: 'boolean',
        cellId: 'string',
      },
      attrs: (state, { api, props }) => ({
        'tabindex': api.activeTabStop(state) === props.slotKey ? '0' : '-1',
        'aria-pressed':
          !props.isLink && props.isSelectable
            ? String(state.selected !== null && props.cellId.length > 0 && state.selected === props.cellId)
            : undefined,
      }),
      on: {
        focus: (_event, { api, props }) => api.focusSlot(props.slotKey),
        mouseenter: (_event, { api, props }) => api.hoverSlot(props.slotKey),
        mouseleave: (_event, { api, props }) => api.leaveSlot(props.slotKey),
        keydown: (event, { api, props }) =>
          api.keydown(event, {
            sectionIndex: props.sectionIndex,
            rowIndex: props.rowIndex,
            columnIndex: props.columnIndex,
          }),
      },
      bind: (element, { api, props }) => api.bindCell(props.slotKey, element),
    }),
  }),
  agent: { actions: ['select'], items: (api) => api.items(), closed: true },
});

type StatusMatrixHandle = PrimitiveHandle<typeof statusMatrixPrimitive>;

function StatusMatrixCellAnchor({
  matrix,
  slotKey,
  coordinate,
  cell,
  accessibleLabel,
  describedBy,
  isSelectable,
  tileProps,
  onActivate,
  onInspect,
  onLeaveInspect,
  children,
}: {
  readonly matrix: StatusMatrixHandle;
  readonly slotKey: string;
  readonly coordinate: StatusMatrixCoordinate;
  readonly cell: StatusMatrixCell & { readonly href: string };
  readonly accessibleLabel: string;
  readonly describedBy: string;
  readonly isSelectable: boolean;
  readonly tileProps: ReturnType<typeof stylex.props>;
  readonly onActivate: (event: MouseEvent<HTMLAnchorElement>, cell: StatusMatrixCell) => void;
  readonly onInspect: (anchor: HTMLElement) => void;
  readonly onLeaveInspect: () => void;
  readonly children: ReactNode;
}): ReactNode {
  return usePart(
    matrix,
    'cell',
    {
      slotKey,
      sectionIndex: coordinate.sectionIndex,
      rowIndex: coordinate.rowIndex,
      columnIndex: coordinate.columnIndex,
      isLink: true,
      isSelectable,
      cellId: cell.id,
    },
    {
      'href': cell.href,
      'aria-label': accessibleLabel,
      'aria-describedby': describedBy,
      'onClick': (event) => onActivate(event, cell),
      'onMouseEnter': (event) => onInspect(event.currentTarget),
      'onMouseLeave': () => onLeaveInspect(),
      'onFocus': (event) => onInspect(event.currentTarget),
      'onBlur': () => onLeaveInspect(),
      ...tileProps,
      children,
    },
    'a',
  );
}

function StatusMatrixCellButton({
  matrix,
  slotKey,
  coordinate,
  cell,
  accessibleLabel,
  describedBy,
  isSelectable,
  tileProps,
  onInspect,
  onLeaveInspect,
  children,
}: {
  readonly matrix: StatusMatrixHandle;
  readonly slotKey: string;
  readonly coordinate: StatusMatrixCoordinate;
  readonly cell: StatusMatrixCell | undefined;
  readonly accessibleLabel: string;
  readonly describedBy: string;
  readonly isSelectable: boolean;
  readonly tileProps: ReturnType<typeof stylex.props>;
  readonly onInspect: (anchor: HTMLElement) => void;
  readonly onLeaveInspect: () => void;
  readonly children: ReactNode;
}): ReactNode {
  return usePart(
    matrix,
    'cell',
    {
      slotKey,
      sectionIndex: coordinate.sectionIndex,
      rowIndex: coordinate.rowIndex,
      columnIndex: coordinate.columnIndex,
      isLink: false,
      isSelectable,
      cellId: cell?.id ?? '',
    },
    {
      'type': 'button',
      'aria-label': accessibleLabel,
      'aria-describedby': describedBy,
      'onClick': (event) => {
        matrix.api.focusSlot(slotKey);
        if (cell !== undefined && isSelectable) {
          matrix.api.toggleCell(cell.id, event.nativeEvent);
        }
      },
      'onMouseEnter': (event) => onInspect(event.currentTarget),
      'onMouseLeave': () => onLeaveInspect(),
      'onFocus': (event) => onInspect(event.currentTarget),
      'onBlur': () => onLeaveInspect(),
      ...tileProps,
      children,
    },
    'button',
  );
}

/**
 * Aligned coordinate matrix for discrete execution states, categorical outcomes, and numeric scores across rows and
 * real columns (such as opponents by seed and side, or tasks by checkpoint). Supports single-tab-stop keyboard arrow
 * navigation, native anchor cells, grouped column headers, and a fixed-height inspection readout.
 */
export function StatusMatrix({
  title,
  description,
  report,
  locale,
  headerStatus,
  footerLegend = true,
  density = 'regular',
  sections,
  cells,
  outcomes,
  emptyLabel = DEFAULT_EMPTY_LABEL,
  selected = null,
  onSelectedChange,
}: StatusMatrixProps): ReactNode {
  const titleHeadingId = useId();
  const readoutId = useId();
  const hover = useFloatingHoverCard();
  const isCompact = density === 'compact';

  const uniqueSections = useMemo(() => sanitizeSections(sections), [sections]);

  const rowGroupsBySection = useMemo(
    () => uniqueSections.map((section) => buildRowGroupMeta(section.rows)),
    [uniqueSections],
  );

  const cellLookup = useMemo(() => {
    const scoped = new Map<string, StatusMatrixCell>();
    const unscoped = new Map<string, StatusMatrixCell>();

    for (const cell of cells) {
      if (cell.sectionId !== undefined) {
        scoped.set(cellSlotKey(cell.sectionId, cell.rowId, cell.columnId), cell);
      } else {
        unscoped.set(cellSlotKey('', cell.rowId, cell.columnId), cell);
      }
    }

    return { scoped, unscoped };
  }, [cells]);

  function lookupCell(sectionId: string, rowId: string, columnId: string): StatusMatrixCell | undefined {
    const exact = cellLookup.scoped.get(cellSlotKey(sectionId, rowId, columnId));

    if (exact !== undefined) {
      return exact;
    }

    return cellLookup.unscoped.get(cellSlotKey('', rowId, columnId));
  }

  const shapes: readonly SectionGridShape[] = useMemo(
    () => uniqueSections.map((section) => ({ rowCount: section.rows.length, columnCount: section.columns.length })),
    [uniqueSections],
  );

  const hasRenderableGrid = uniqueSections.some((section) => section.rows.length > 0 && section.columns.length > 0);

  const slotInfo = useMemo(() => {
    const readouts = new Map<string, string>();
    const hoverCards = new Map<string, FloatingHoverContent>();
    const items: Array<{ readonly value: string; readonly label: string }> = [];
    const slotKeysByCoordinate: string[][][] = [];
    let firstSlot: string | null = null;
    let selectedSlot: string | null = null;

    for (let sectionIndex = 0; sectionIndex < uniqueSections.length; sectionIndex += 1) {
      const section = uniqueSections[sectionIndex];

      if (section === undefined) {
        continue;
      }

      const sectionRowGroups = rowGroupsBySection[sectionIndex]?.entries ?? [];
      const sectionRows: string[][] = [];

      for (let rowIndex = 0; rowIndex < section.rows.length; rowIndex += 1) {
        const row = section.rows[rowIndex];

        if (row === undefined) {
          continue;
        }

        const groupEntry = sectionRowGroups[rowIndex];
        const accessibleRowLabel = resolveAccessibleRowLabel(row, groupEntry);
        const rowSlots: string[] = [];

        for (const column of section.columns) {
          const slotKey = cellSlotKey(section.id, row.id, column.id);
          const cell = lookupCell(section.id, row.id, column.id);
          const presentation = resolveCellPresentation(cell, section, row, outcomes, locale);
          const line = buildReadoutLine({
            rowLabel: accessibleRowLabel,
            columnLabel: column.label,
            statusText: presentation.statusText,
            health: cell?.health,
            detail: cell?.detail,
          });

          if (firstSlot === null) {
            firstSlot = slotKey;
          }

          if (selected !== null && selectedSlot === null && cell?.id === selected) {
            selectedSlot = slotKey;
          }

          if (cell !== undefined) {
            items.push({ value: cell.id, label: line });
          }

          readouts.set(slotKey, line);
          const secondaryParts = [presentation.statusText];

          if (cell?.health === 'warning') {
            secondaryParts.push('Warning');
          } else if (cell?.health === 'stale') {
            secondaryParts.push('Stale');
          }

          if (cell?.detail !== undefined && cell.detail.length > 0) {
            secondaryParts.push(cell.detail);
          }

          hoverCards.set(slotKey, {
            primary: `${accessibleRowLabel} · ${column.label}`,
            secondary: secondaryParts.join(' · '),
          });
          rowSlots.push(slotKey);
        }

        sectionRows.push(rowSlots);
      }

      slotKeysByCoordinate.push(sectionRows);
    }

    return { readouts, hoverCards, items, slotKeysByCoordinate, firstSlot, selectedSlot };
  }, [uniqueSections, rowGroupsBySection, cellLookup, outcomes, locale, selected]);

  const matrix = usePrimitive(statusMatrixPrimitive, {
    selected,
    onSelectedChange,
    shapes,
    slotKeysByCoordinate: slotInfo.slotKeysByCoordinate,
    readouts: slotInfo.readouts,
    items: slotInfo.items,
    firstSlot: slotInfo.firstSlot,
    selectedSlot: slotInfo.selectedSlot,
  });

  const readoutTextNode = usePart(matrix, 'readout', {}, { children: (state) => state.text || '\u00A0' }, 'span');

  const legendEntries = useMemo(
    () => (footerLegend ? buildLegendEntries(uniqueSections, cells, outcomes) : []),
    [footerLegend, uniqueSections, cells, outcomes],
  );

  function handleAnchorClick(event: MouseEvent<HTMLAnchorElement>, cell: StatusMatrixCell): void {
    if (!isCurrentPageClick(event)) {
      return;
    }

    if (cell.onNavigate !== undefined) {
      event.preventDefault();
      cell.onNavigate();
    }

    if (onSelectedChange !== undefined) {
      matrix.api.activateLink(cell.id, event.nativeEvent);
    }
  }

  const gridRoot = usePart(
    matrix,
    'root',
    { density },
    {
      ...stylex.props(styles.sections),
      onMouseLeave: hover.containerProps.onMouseLeave,
      children: hasRenderableGrid
        ? uniqueSections.map((section, sectionIndex) => {
            if (section.rows.length === 0 || section.columns.length === 0) {
              return null;
            }

            const { spans, groupStartColumnIds } = buildColumnGroupSpans(section);
            const hasGroups = spans.length > 0;
            const sectionRowGroupInfo = rowGroupsBySection[sectionIndex];
            const rowGroups = sectionRowGroupInfo?.entries ?? [];
            const rowGroupRuns = sectionRowGroupInfo?.runs ?? [];
            const hasAnyRowGroups = sectionRowGroupInfo?.hasAnyRowGroups ?? false;
            const hasSubLabels = section.rows.some((row) => row.subLabel !== undefined && row.subLabel.length > 0);
            const hasGroupSummary = section.rows.some(
              (row) => row.groupSummary !== undefined && row.groupSummary.length > 0,
            );
            const hasSubSummary = section.rows.some((row) => row.subSummary !== undefined && row.subSummary.length > 0);
            const hasRowSummary = section.rows.some((row) => row.summary !== undefined && row.summary.length > 0);
            const showPerRowSubColumn = hasGroupSummary ? hasSubSummary || hasRowSummary : hasSubSummary;
            const showGroupSummaryColumn = hasGroupSummary;
            const showPerRowPrimaryColumn = !hasGroupSummary && (hasRowSummary || section.summaryHeader !== undefined);
            const showRightSummaryColumn = showGroupSummaryColumn || showPerRowPrimaryColumn;
            // Lock tile width strictly from declared numeric formatting so columns never shift when results stream in.
            const isNumericSection =
              section.valueFormat !== undefined ||
              section.numericScale !== undefined ||
              section.rows.some((row) => row.numericScale !== undefined);
            const sectionHeadingId = section.label !== undefined ? `${titleHeadingId}-s${sectionIndex}` : undefined;

            const renderRow = (row: StatusMatrixRow, rowIndex: number): ReactNode => {
              const groupEntry = rowGroups[rowIndex];
              const isGroupStart = groupEntry?.isGroupStart ?? true;
              const groupSpan = groupEntry?.groupSpan ?? 1;
              const isGroupedSubRow = groupEntry?.isGroupedSubRow ?? false;
              const hasDividerAbove = groupEntry?.hasGroupBoundaryAbove ?? false;
              const groupStartIndex = groupEntry?.groupStartIndex ?? rowIndex;
              const displayLabel = groupEntry?.displayGroupLabel ?? row.label;
              const displaySecondary = groupEntry?.displayGroupSecondary ?? row.secondary;
              const accessibleRowLabel = resolveAccessibleRowLabel(row, groupEntry);

              const perRowSubText = showPerRowSubColumn
                ? hasGroupSummary
                  ? (row.subSummary ?? row.summary)
                  : row.subSummary
                : undefined;
              const perRowPrimaryText = showPerRowPrimaryColumn ? row.summary : undefined;
              const groupSummaryText = showGroupSummaryColumn ? groupEntry?.displayGroupSummary : undefined;

              const perRowSubSummaryId =
                perRowSubText !== undefined && perRowSubText.length > 0
                  ? `${titleHeadingId}-s${sectionIndex}-r${rowIndex}-sub-summary`
                  : undefined;
              const perRowPrimarySummaryId =
                perRowPrimaryText !== undefined && perRowPrimaryText.length > 0
                  ? `${titleHeadingId}-s${sectionIndex}-r${rowIndex}-summary`
                  : undefined;
              const groupSummaryId =
                groupSummaryText !== undefined && groupSummaryText.length > 0
                  ? `${titleHeadingId}-s${sectionIndex}-g${groupStartIndex}-summary`
                  : undefined;

              const rowSummaryIds = [perRowSubSummaryId, perRowPrimarySummaryId, groupSummaryId].filter(
                (id): id is string => id !== undefined,
              );
              const subRowDescribedBy =
                [perRowSubSummaryId, perRowPrimarySummaryId].filter((id): id is string => id !== undefined).join(' ') ||
                undefined;
              const groupHeaderDescribedBy = groupSpan > 1 ? groupSummaryId : rowSummaryIds.join(' ') || undefined;

              return (
                <tr
                  key={row.id}
                  data-status-matrix-row={row.id}
                  data-row-group={groupEntry?.groupId ?? undefined}
                  data-row-group-start={hasDividerAbove ? '' : undefined}
                >
                  {isGroupStart && (
                    <th
                      scope={groupSpan > 1 ? 'rowgroup' : 'row'}
                      rowSpan={groupSpan > 1 ? groupSpan : undefined}
                      aria-describedby={groupHeaderDescribedBy}
                      {...stylex.props(
                        styles.rowHead,
                        isCompact && styles.rowHeadCompact,
                        hasDividerAbove && styles.rowGroupDivider,
                      )}
                    >
                      <span {...stylex.props(styles.rowLabelWrap)}>
                        <span
                          title={displayLabel}
                          {...stylex.props(styles.rowLabel, isCompact && styles.rowLabelCompact)}
                        >
                          {displayLabel}
                        </span>
                        {displaySecondary !== undefined && (
                          <span title={displaySecondary} {...stylex.props(styles.rowSecondary)}>
                            {displaySecondary}
                          </span>
                        )}
                      </span>
                    </th>
                  )}
                  {hasSubLabels && (
                    <th
                      scope="row"
                      aria-describedby={subRowDescribedBy}
                      data-status-matrix-sub-label={row.subLabel ?? ''}
                      {...stylex.props(styles.subLabelCell, hasDividerAbove && styles.rowGroupDivider)}
                    >
                      {row.subLabel ?? ''}
                    </th>
                  )}
                  {section.columns.map((column, columnIndex) => {
                    const slotKey = cellSlotKey(section.id, row.id, column.id);
                    const cell = lookupCell(section.id, row.id, column.id);
                    const presentation = resolveCellPresentation(cell, section, row, outcomes, locale);
                    const isSelected = selected !== null && cell?.id === selected;
                    const isSelectable = onSelectedChange !== undefined;
                    const isInteractive = cell?.href !== undefined || (cell !== undefined && isSelectable);
                    const coordinate: StatusMatrixCoordinate = { sectionIndex, rowIndex, columnIndex };
                    const accessibleLabel =
                      cell?.ariaLabel ??
                      buildReadoutLine({
                        rowLabel: accessibleRowLabel,
                        columnLabel: column.label,
                        statusText: presentation.statusText,
                        health: cell?.health,
                        detail: cell?.detail,
                      });
                    const describedBy = [readoutId, ...rowSummaryIds].join(' ');

                    const sharedTileStyles = stylex.props(
                      styles.tile,
                      isNumericSection && !isCompact && styles.tileNumeric,
                      isCompact && !isNumericSection && styles.tileCompact,
                      isCompact && !isNumericSection && isGroupedSubRow && styles.tileCompactGrouped,
                      isCompact && isNumericSection && styles.tileNumericCompact,
                      tileStyleForKind(presentation),
                      presentation.numericFill !== undefined && styles.tileNumericFill(presentation.numericFill),
                      isInteractive && styles.tileInteractive,
                      isSelected && styles.tileSelected,
                    );

                    const cellContents = (
                      <>
                        <span
                          aria-hidden
                          {...stylex.props(
                            (presentation.kind === 'running' || presentation.kind === 'retrying') &&
                              styles.glyphRunning,
                          )}
                        >
                          {presentation.glyph}
                        </span>
                        {cell?.health !== undefined && (
                          <span
                            aria-hidden
                            data-cell-health={cell.health}
                            {...stylex.props(
                              styles.healthBadge,
                              cell.health === 'warning' ? styles.healthWarning : styles.healthStale,
                            )}
                          >
                            !
                          </span>
                        )}
                        {presentation.progressPercent !== undefined && (
                          <span aria-hidden data-cell-progress="" {...stylex.props(styles.progressTrack)}>
                            <span
                              {...stylex.props(
                                styles.progressBar,
                                presentation.kind === 'retrying'
                                  ? styles.progressBarRetrying
                                  : styles.progressBarRunning,
                                styles.progressWidth(`${presentation.progressPercent}%`),
                              )}
                            />
                          </span>
                        )}
                      </>
                    );

                    return (
                      <td
                        key={column.id}
                        role="gridcell"
                        aria-selected={isSelectable ? isSelected : undefined}
                        data-cell-id={cell?.id}
                        data-cell-lifecycle={cell?.lifecycle ?? 'unavailable'}
                        data-cell-kind={presentation.kind}
                        data-numeric-tone={presentation.numericTone}
                        {...stylex.props(
                          styles.gridCell,
                          groupStartColumnIds.has(column.id) && styles.groupDivider,
                          hasDividerAbove && styles.rowGroupDivider,
                        )}
                      >
                        {cell?.href !== undefined ? (
                          <StatusMatrixCellAnchor
                            matrix={matrix}
                            slotKey={slotKey}
                            coordinate={coordinate}
                            cell={{ ...cell, href: cell.href }}
                            accessibleLabel={accessibleLabel}
                            describedBy={describedBy}
                            isSelectable={isSelectable}
                            tileProps={sharedTileStyles}
                            onActivate={handleAnchorClick}
                            onInspect={(anchor) => {
                              const content = slotInfo.hoverCards.get(slotKey);

                              if (content !== undefined) {
                                hover.show(anchor, content);
                              }
                            }}
                            onLeaveInspect={hover.scheduleHide}
                          >
                            {cellContents}
                          </StatusMatrixCellAnchor>
                        ) : (
                          <StatusMatrixCellButton
                            matrix={matrix}
                            slotKey={slotKey}
                            coordinate={coordinate}
                            cell={cell}
                            accessibleLabel={accessibleLabel}
                            describedBy={describedBy}
                            isSelectable={isSelectable}
                            tileProps={sharedTileStyles}
                            onInspect={(anchor) => {
                              const content = slotInfo.hoverCards.get(slotKey);

                              if (content !== undefined) {
                                hover.show(anchor, content);
                              }
                            }}
                            onLeaveInspect={hover.scheduleHide}
                          >
                            {cellContents}
                          </StatusMatrixCellButton>
                        )}
                      </td>
                    );
                  })}
                  {showPerRowSubColumn && (
                    <td
                      id={perRowSubSummaryId}
                      data-status-matrix-sub-summary=""
                      {...stylex.props(styles.subSummaryCell, hasDividerAbove && styles.rowGroupDivider)}
                    >
                      {perRowSubText !== undefined && section.subSummaryHeader !== undefined && (
                        <span {...stylex.props(accessibility.hidden)}>{`${section.subSummaryHeader}: `}</span>
                      )}
                      {perRowSubText ?? ''}
                    </td>
                  )}
                  {showPerRowPrimaryColumn && (
                    <td
                      id={perRowPrimarySummaryId}
                      data-status-matrix-summary=""
                      {...stylex.props(
                        styles.summaryCell,
                        isCompact && styles.summaryCellCompact,
                        hasDividerAbove && styles.rowGroupDivider,
                      )}
                    >
                      {perRowPrimaryText !== undefined && section.summaryHeader !== undefined && (
                        <span {...stylex.props(accessibility.hidden)}>{`${section.summaryHeader}: `}</span>
                      )}
                      {perRowPrimaryText ?? ''}
                    </td>
                  )}
                  {showGroupSummaryColumn && isGroupStart && (
                    <td
                      id={groupSummaryId}
                      rowSpan={groupSpan > 1 ? groupSpan : undefined}
                      data-status-matrix-group-summary=""
                      {...stylex.props(
                        styles.summaryCell,
                        isCompact && styles.summaryCellCompact,
                        styles.summaryCellStrong,
                        hasDividerAbove && styles.rowGroupDivider,
                      )}
                    >
                      {groupSummaryText !== undefined && section.summaryHeader !== undefined && (
                        <span {...stylex.props(accessibility.hidden)}>{`${section.summaryHeader}: `}</span>
                      )}
                      {groupSummaryText ?? ''}
                    </td>
                  )}
                </tr>
              );
            };

            return (
              <div key={section.id} data-status-matrix-section={section.id} {...stylex.props(styles.section)}>
                {section.label !== undefined && (
                  <p id={sectionHeadingId} {...stylex.props(styles.sectionHeading)}>
                    {section.label}
                  </p>
                )}
                <div {...stylex.props(styles.scroll)}>
                  <table
                    role="grid"
                    aria-labelledby={sectionHeadingId ?? titleHeadingId}
                    aria-describedby={readoutId}
                    {...stylex.props(styles.table)}
                  >
                    <thead>
                      {hasGroups && (
                        <tr>
                          <th scope="col" rowSpan={2} {...stylex.props(styles.cornerHead)}>
                            <span {...stylex.props(accessibility.hidden)}>Row</span>
                          </th>
                          {hasSubLabels && (
                            <th scope="col" rowSpan={2} {...stylex.props(styles.subLabelHead)}>
                              {section.subLabelHeader !== undefined ? (
                                section.subLabelHeader
                              ) : (
                                <span {...stylex.props(accessibility.hidden)}>Sub-row</span>
                              )}
                            </th>
                          )}
                          {spans.map((span) => (
                            <th
                              key={span.key}
                              scope={span.label !== null ? 'colgroup' : undefined}
                              colSpan={span.span}
                              {...stylex.props(styles.groupHead, span.isGroupStart && styles.groupDivider)}
                            >
                              {span.label ?? ''}
                            </th>
                          ))}
                          {showPerRowSubColumn && (
                            <th
                              scope="col"
                              rowSpan={2}
                              {...stylex.props(styles.summaryHead, isCompact && styles.summaryHeadCompact)}
                            >
                              {section.subSummaryHeader !== undefined ? (
                                section.subSummaryHeader
                              ) : (
                                <span {...stylex.props(accessibility.hidden)}>Sub-row summary</span>
                              )}
                            </th>
                          )}
                          {showRightSummaryColumn && (
                            <th
                              scope="col"
                              rowSpan={2}
                              {...stylex.props(styles.summaryHead, isCompact && styles.summaryHeadCompact)}
                            >
                              {section.summaryHeader ?? ''}
                            </th>
                          )}
                        </tr>
                      )}
                      <tr>
                        {!hasGroups && (
                          <th scope="col" {...stylex.props(styles.cornerHead)}>
                            <span {...stylex.props(accessibility.hidden)}>Row</span>
                          </th>
                        )}
                        {!hasGroups && hasSubLabels && (
                          <th scope="col" {...stylex.props(styles.subLabelHead)}>
                            {section.subLabelHeader !== undefined ? (
                              section.subLabelHeader
                            ) : (
                              <span {...stylex.props(accessibility.hidden)}>Sub-row</span>
                            )}
                          </th>
                        )}
                        {section.columns.map((column) => (
                          <th
                            key={column.id}
                            scope="col"
                            title={column.label}
                            {...stylex.props(
                              styles.columnHead,
                              isCompact && styles.columnHeadCompact,
                              groupStartColumnIds.has(column.id) && styles.groupDivider,
                            )}
                          >
                            {column.shortLabel ?? column.label}
                          </th>
                        ))}
                        {!hasGroups && showPerRowSubColumn && (
                          <th scope="col" {...stylex.props(styles.summaryHead, isCompact && styles.summaryHeadCompact)}>
                            {section.subSummaryHeader !== undefined ? (
                              section.subSummaryHeader
                            ) : (
                              <span {...stylex.props(accessibility.hidden)}>Sub-row summary</span>
                            )}
                          </th>
                        )}
                        {!hasGroups && showRightSummaryColumn && (
                          <th scope="col" {...stylex.props(styles.summaryHead, isCompact && styles.summaryHeadCompact)}>
                            {section.summaryHeader ?? ''}
                          </th>
                        )}
                      </tr>
                    </thead>
                    {hasAnyRowGroups ? (
                      rowGroupRuns.map((run) => (
                        <tbody key={run.key} data-status-matrix-group-body={run.isMultiRowGroup ? run.key : undefined}>
                          {section.rows
                            .slice(run.start, run.start + run.length)
                            .map((row, offset) => renderRow(row, run.start + offset))}
                        </tbody>
                      ))
                    ) : (
                      <tbody>{section.rows.map((row, rowIndex) => renderRow(row, rowIndex))}</tbody>
                    )}
                  </table>
                </div>
              </div>
            );
          })
        : null,
    },
    'div',
  );

  return (
    <ChartFrame
      title={<span id={titleHeadingId}>{title}</span>}
      description={description}
      report={report}
      actions={headerStatus}
      footer={
        hasRenderableGrid && footerLegend && legendEntries.length > 0 ? (
          <div {...stylex.props(styles.footer)}>
            <ul aria-label="Cell legend" data-status-matrix-legend="" {...stylex.props(styles.legend)}>
              {legendEntries.map((entry) => (
                <li key={entry.key} {...stylex.props(styles.legendItem)}>
                  <span aria-hidden {...stylex.props(styles.legendSwatch, legendStyleForSwatch(entry.swatch))}>
                    {entry.glyph}
                  </span>
                  <span>{entry.label}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : undefined
      }
    >
      {!hasRenderableGrid ? <FigureEmpty>{emptyLabel}</FigureEmpty> : gridRoot}
      {hasRenderableGrid && (
        <span id={readoutId} data-status-matrix-readout="" {...stylex.props(accessibility.hidden)}>
          {readoutTextNode}
        </span>
      )}
      <FloatingHoverCard {...hover.cardProps} />
    </ChartFrame>
  );
}
