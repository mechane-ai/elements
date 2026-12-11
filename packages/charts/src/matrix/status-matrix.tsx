import * as stylex from '@stylexjs/stylex';
import { createChange, definePrimitive } from '@ui-sdk/core';
import type { ChangeDetails } from '@ui-sdk/core';
import { usePart, usePrimitive } from '@ui-sdk/react/primitive';
import type { PrimitiveHandle } from '@ui-sdk/react/primitive';
import { useId, useMemo } from 'react';
import type { MouseEvent, ReactNode } from 'react';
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
import { ChartFrame, ChartReadout } from '../chart-frame.tsx';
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
}

export interface StatusMatrixSection {
  readonly id: string;
  readonly label?: string | undefined;
  readonly columnGroups?: readonly StatusMatrixColumnGroup[] | undefined;
  readonly columns: readonly StatusMatrixColumn[];
  readonly rows: readonly StatusMatrixRow[];
  readonly summaryHeader?: string | undefined;
  readonly valueFormat?: Intl.NumberFormatOptions | undefined;
  readonly domain?: readonly [number, number] | undefined;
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
    borderSpacing: 2,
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
  rowHead: {
    position: 'sticky',
    insetInlineStart: 0,
    zIndex: layers.sticky,
    backgroundColor: colors.surface,
    paddingBlock: spacing.xs,
    paddingInlineEnd: spacing.md,
    textAlign: 'start',
    verticalAlign: 'middle',
    fontWeight: typography.regularWeight,
    whiteSpace: 'nowrap',
    maxWidth: 220,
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
  rowSecondary: {
    color: colors.muted,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  gridCell: { padding: 0, textAlign: 'center', verticalAlign: 'middle' },
  summaryCell: {
    paddingBlock: spacing.xs,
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

function numericFillColor(value: number, domain: readonly [number, number]): string {
  const [min, max] = domain;
  const span = max - min;
  const ratio =
    Number.isFinite(span) && span > 0 && Number.isFinite(value) ? Math.min(Math.max((value - min) / span, 0), 1) : 0;
  // Minimum 6% tint keeps a completed 0.0% score visually distinct from a queued cell.
  const share = Math.round(6 + ratio * 28);

  return `color-mix(in srgb, ${chartColors.series1} ${share}%, ${colors.surface})`;
}

function resolveCellPresentation(
  cell: StatusMatrixCell | undefined,
  section: StatusMatrixSection,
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
        const domain = section.domain ?? DEFAULT_DOMAIN;
        const formatted = formatValue({
          value: cell.result.value,
          locale,
          format: section.valueFormat ?? DEFAULT_NUMERIC_FORMAT,
        });

        return {
          glyph: formatted,
          statusText: formatted,
          kind: 'numeric',
          numericFill: numericFillColor(cell.result.value, domain),
        };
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
      return styles.tileNumericComplete;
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
  const hasDeclaredNumeric = sections.some((section) => section.valueFormat !== undefined);
  let hasNumeric = hasDeclaredNumeric;
  let hasRetrying = false;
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
      case 'retrying':
        hasRetrying = true;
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
      case 'queued':
      case 'running':
      case 'failed':
        break;
    }
  }

  // Declared outcomes and base execution states stay stable from t = 0 so the legend does not shift mid-run.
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

  if (hasNumeric) {
    add({ key: 'numeric', label: 'Score', glyph: '#', swatch: 'numeric' });
  }

  add({ key: 'running', label: 'Running', glyph: '●', swatch: 'running' });

  if (hasRetrying) {
    add({ key: 'retrying', label: 'Retrying', glyph: '↻', swatch: 'retrying' });
  }

  add({ key: 'queued', label: 'Queued', glyph: '○', swatch: 'queued' });
  add({ key: 'failed', label: 'Failed', glyph: '×', swatch: 'failed' });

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
    root: slot({ attrs: () => ({ 'data-mechane-status-matrix': '' }) }),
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
  sections,
  cells,
  outcomes,
  emptyLabel = DEFAULT_EMPTY_LABEL,
  selected = null,
  onSelectedChange,
}: StatusMatrixProps): ReactNode {
  const titleHeadingId = useId();
  const readoutId = useId();

  const uniqueSections = useMemo(() => sanitizeSections(sections), [sections]);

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
    const items: Array<{ readonly value: string; readonly label: string }> = [];
    const slotKeysByCoordinate: string[][][] = [];
    let firstSlot: string | null = null;
    let selectedSlot: string | null = null;

    for (const section of uniqueSections) {
      const sectionRows: string[][] = [];

      for (const row of section.rows) {
        const rowSlots: string[] = [];

        for (const column of section.columns) {
          const slotKey = cellSlotKey(section.id, row.id, column.id);
          const cell = lookupCell(section.id, row.id, column.id);
          const presentation = resolveCellPresentation(cell, section, outcomes, locale);
          const line = buildReadoutLine({
            rowLabel: row.label,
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
          rowSlots.push(slotKey);
        }

        sectionRows.push(rowSlots);
      }

      slotKeysByCoordinate.push(sectionRows);
    }

    return { readouts, items, slotKeysByCoordinate, firstSlot, selectedSlot };
  }, [uniqueSections, cellLookup, outcomes, locale, selected]);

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
    {},
    {
      ...stylex.props(styles.sections),
      children: hasRenderableGrid
        ? uniqueSections.map((section, sectionIndex) => {
            if (section.rows.length === 0 || section.columns.length === 0) {
              return null;
            }

            const { spans, groupStartColumnIds } = buildColumnGroupSpans(section);
            const hasGroups = spans.length > 0;
            const hasSummary =
              section.summaryHeader !== undefined || section.rows.some((row) => row.summary !== undefined);
            // Lock tile width strictly from declared numeric formatting so columns never shift when results stream in.
            const isNumericSection = section.valueFormat !== undefined;
            const sectionHeadingId = section.label !== undefined ? `${titleHeadingId}-s${sectionIndex}` : undefined;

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
                          {hasSummary && (
                            <th scope="col" rowSpan={2} {...stylex.props(styles.summaryHead)}>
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
                        {section.columns.map((column) => (
                          <th
                            key={column.id}
                            scope="col"
                            title={column.label}
                            {...stylex.props(
                              styles.columnHead,
                              groupStartColumnIds.has(column.id) && styles.groupDivider,
                            )}
                          >
                            {column.shortLabel ?? column.label}
                          </th>
                        ))}
                        {!hasGroups && hasSummary && (
                          <th scope="col" {...stylex.props(styles.summaryHead)}>
                            {section.summaryHeader ?? ''}
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {section.rows.map((row, rowIndex) => {
                        const rowSummaryId =
                          row.summary !== undefined && row.summary.length > 0
                            ? `${titleHeadingId}-s${sectionIndex}-r${rowIndex}-summary`
                            : undefined;

                        return (
                          <tr key={row.id} data-status-matrix-row={row.id}>
                            <th scope="row" aria-describedby={rowSummaryId} {...stylex.props(styles.rowHead)}>
                              <span {...stylex.props(styles.rowLabelWrap)}>
                                <span title={row.label} {...stylex.props(styles.rowLabel)}>
                                  {row.label}
                                </span>
                                {row.secondary !== undefined && (
                                  <span title={row.secondary} {...stylex.props(styles.rowSecondary)}>
                                    {row.secondary}
                                  </span>
                                )}
                              </span>
                            </th>
                            {section.columns.map((column, columnIndex) => {
                              const slotKey = cellSlotKey(section.id, row.id, column.id);
                              const cell = lookupCell(section.id, row.id, column.id);
                              const presentation = resolveCellPresentation(cell, section, outcomes, locale);
                              const isSelected = selected !== null && cell?.id === selected;
                              const isSelectable = onSelectedChange !== undefined;
                              const isInteractive = cell?.href !== undefined || (cell !== undefined && isSelectable);
                              const coordinate: StatusMatrixCoordinate = { sectionIndex, rowIndex, columnIndex };
                              const accessibleLabel =
                                cell?.ariaLabel ??
                                buildReadoutLine({
                                  rowLabel: row.label,
                                  columnLabel: column.label,
                                  statusText: presentation.statusText,
                                  health: cell?.health,
                                  detail: cell?.detail,
                                });
                              const describedBy =
                                rowSummaryId !== undefined ? `${readoutId} ${rowSummaryId}` : readoutId;

                              const sharedTileStyles = stylex.props(
                                styles.tile,
                                isNumericSection && styles.tileNumeric,
                                tileStyleForKind(presentation),
                                presentation.numericFill !== undefined &&
                                  styles.tileNumericFill(presentation.numericFill),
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
                                  {...stylex.props(
                                    styles.gridCell,
                                    groupStartColumnIds.has(column.id) && styles.groupDivider,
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
                                    >
                                      {cellContents}
                                    </StatusMatrixCellButton>
                                  )}
                                </td>
                              );
                            })}
                            {hasSummary && (
                              <td id={rowSummaryId} {...stylex.props(styles.summaryCell)}>
                                {row.summary !== undefined && section.summaryHeader !== undefined && (
                                  <span {...stylex.props(accessibility.hidden)}>{`${section.summaryHeader}: `}</span>
                                )}
                                {row.summary ?? ''}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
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
        hasRenderableGrid ? (
          <div {...stylex.props(styles.footer)}>
            {footerLegend && (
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
            )}
            <ChartReadout id={readoutId}>{readoutTextNode}</ChartReadout>
          </div>
        ) : undefined
      }
    >
      {!hasRenderableGrid ? <FigureEmpty>{emptyLabel}</FigureEmpty> : gridRoot}
    </ChartFrame>
  );
}
