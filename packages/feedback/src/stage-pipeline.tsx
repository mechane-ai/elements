import * as stylex from '@stylexjs/stylex';
import { Check, LoaderCircle, Minus, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { accessibility } from '../../foundations/src/accessibility.ts';
import { conditions } from '../../foundations/src/constants.stylex.ts';
import { colors, motion, radii, spacing, typography } from '../../foundations/src/tokens.stylex.ts';

export type StagePipelineState = 'pending' | 'active' | 'complete' | 'failed' | 'skipped';

export interface StagePipelineStage {
  readonly id: string;
  readonly label: string;
  readonly state: StagePipelineState;
  readonly detail?: string | undefined;
  readonly progress?: { readonly value: number; readonly max: number; readonly label: string } | undefined;
}

export interface StagePipelineProps {
  readonly label: string;
  readonly stages: readonly StagePipelineStage[];
  readonly orientation?: 'horizontal' | 'vertical' | undefined;
}

const spin = stylex.keyframes({ from: { transform: 'rotate(0deg)' }, to: { transform: 'rotate(360deg)' } });

const pulse = stylex.keyframes({ '0%': { opacity: 1 }, '50%': { opacity: 0.45 }, '100%': { opacity: 1 } });

const styles = stylex.create({
  list: {
    margin: 0,
    padding: 0,
    listStyleType: 'none',
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    fontFamily: typography.fontFamily,
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
    fontWeight: typography.regularWeight,
    color: colors.ink,
    WebkitFontSmoothing: 'antialiased',
  },
  listHorizontal: {
    display: 'flex',
    flexDirection: { default: 'row', [conditions.compactText]: 'column' },
    alignItems: { default: 'flex-start', [conditions.compactText]: 'stretch' },
    gap: { default: spacing.sm, [conditions.compactText]: 0 },
  },
  listVertical: { display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 0 },
  item: { position: 'relative', minWidth: 0 },
  itemHorizontal: {
    display: { default: 'flex', [conditions.compactText]: 'grid' },
    flexDirection: 'column',
    gridTemplateColumns: '20px minmax(0, 1fr)',
    flex: { default: '1 1 0%', [conditions.compactText]: '0 0 auto' },
    rowGap: { default: spacing.sm, [conditions.compactText]: 0 },
    columnGap: { default: 0, [conditions.compactText]: spacing.md },
  },
  itemVertical: {
    display: 'grid',
    gridTemplateColumns: '20px minmax(0, 1fr)',
    flex: '0 0 auto',
    rowGap: 0,
    columnGap: spacing.md,
  },
  rail: { display: 'flex', alignItems: 'center', flexShrink: 0 },
  railHorizontal: {
    flexDirection: { default: 'row', [conditions.compactText]: 'column' },
    width: { default: '100%', [conditions.compactText]: 20 },
    gap: { default: spacing.sm, [conditions.compactText]: spacing.xs },
    paddingTop: { default: 0, [conditions.compactText]: spacing.xxs },
  },
  railVertical: { flexDirection: 'column', width: 20, gap: spacing.xs, paddingTop: spacing.xxs },
  node: {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 20,
    height: 20,
    borderRadius: '50%',
    boxSizing: 'border-box',
    flexShrink: 0,
    borderWidth: 1.5,
    borderStyle: 'solid',
    transitionProperty: 'background-color, border-color, color, box-shadow',
    transitionDuration: { default: motion.duration, [conditions.reducedMotion]: '0ms' },
    transitionTimingFunction: motion.easing,
  },
  nodePending: { backgroundColor: colors.surface, borderColor: colors.faint, color: colors.faint },
  nodeActive: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.ink,
    color: colors.ink,
    boxShadow: `0 0 0 2px ${colors.line}`,
  },
  nodeComplete: { backgroundColor: colors.accent, borderColor: colors.accent, color: colors.inverse },
  nodeFailed: { backgroundColor: colors.dangerSoft, borderColor: colors.danger, color: colors.danger },
  nodeSkipped: {
    backgroundColor: colors.canvas,
    borderStyle: 'dashed',
    borderColor: colors.faint,
    color: colors.muted,
  },
  activeIcon: {
    animationName: { default: spin, [conditions.reducedMotion]: 'none' },
    animationDuration: '1200ms',
    animationTimingFunction: 'linear',
    animationIterationCount: 'infinite',
  },
  connector: {
    flex: 1,
    borderRadius: radii.sm,
    transitionProperty: 'background-color, border-color, opacity',
    transitionDuration: { default: motion.duration, [conditions.reducedMotion]: '0ms' },
    transitionTimingFunction: motion.easing,
  },
  connectorHorizontal: {
    height: { default: 2, [conditions.compactText]: 'auto' },
    width: { default: 'auto', [conditions.compactText]: 2 },
    minWidth: { default: 12, [conditions.compactText]: 0 },
    minHeight: { default: 0, [conditions.compactText]: 16 },
  },
  connectorVertical: { width: 2, height: 'auto', minWidth: 0, minHeight: 16 },
  connectorPending: { backgroundColor: colors.line },
  connectorActive: {
    backgroundColor: colors.ink,
    animationName: { default: pulse, [conditions.reducedMotion]: 'none' },
    animationDuration: '1800ms',
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: 'infinite',
  },
  connectorComplete: { backgroundColor: colors.accent },
  connectorFailed: { backgroundColor: colors.line },
  connectorSkippedHorizontal: {
    backgroundColor: 'transparent',
    borderRadius: 0,
    height: { default: 0, [conditions.compactText]: 'auto' },
    width: { default: 'auto', [conditions.compactText]: 0 },
    borderTopWidth: { default: 2, [conditions.compactText]: 0 },
    borderTopStyle: 'dashed',
    borderTopColor: colors.faint,
    borderLeftWidth: { default: 0, [conditions.compactText]: 2 },
    borderLeftStyle: 'dashed',
    borderLeftColor: colors.faint,
  },
  connectorSkippedVertical: {
    backgroundColor: 'transparent',
    borderRadius: 0,
    width: 0,
    borderLeftWidth: 2,
    borderLeftStyle: 'dashed',
    borderLeftColor: colors.faint,
  },
  body: { display: 'flex', flexDirection: 'column', gap: spacing.xxs, minWidth: 0, maxWidth: '100%' },
  bodyHorizontal: {
    paddingRight: { default: spacing.sm, [conditions.compactText]: 0 },
    paddingBottom: { default: 0, [conditions.compactText]: spacing.lg },
  },
  bodyVertical: { paddingRight: 0, paddingBottom: spacing.lg },
  bodyLast: { paddingRight: 0, paddingBottom: 0 },
  labelRow: { display: 'flex', alignItems: 'baseline', minWidth: 0, maxWidth: '100%' },
  label: { minWidth: 0, maxWidth: '100%', overflowWrap: 'anywhere' },
  labelPending: { color: colors.muted, fontWeight: typography.regularWeight },
  labelActive: { color: colors.ink, fontWeight: typography.strongWeight },
  labelComplete: { color: colors.ink, fontWeight: typography.mediumWeight },
  labelFailed: { color: colors.danger, fontWeight: typography.strongWeight },
  labelSkipped: { color: colors.muted, fontWeight: typography.regularWeight },
  detail: {
    fontFamily: typography.monoFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontVariantNumeric: 'tabular-nums',
    color: colors.muted,
    minWidth: 0,
    maxWidth: '100%',
    overflowWrap: 'anywhere',
  },
  progressTrack: {
    height: 4,
    width: '100%',
    maxWidth: 240,
    marginTop: spacing.xs,
    borderRadius: radii.sm,
    backgroundColor: colors.line,
    overflow: 'hidden',
  },
  progressUnknown: {
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.faint,
    boxSizing: 'border-box',
  },
  progressIndicator: {
    height: '100%',
    borderRadius: radii.sm,
    transitionProperty: 'width',
    transitionDuration: { default: motion.duration, [conditions.reducedMotion]: '0ms' },
    transitionTimingFunction: motion.easing,
  },
  progressFill: (width: string) => ({ width }),
  progressPending: { backgroundColor: colors.muted },
  progressActive: { backgroundColor: colors.ink },
  progressComplete: { backgroundColor: colors.accent },
  progressFailed: { backgroundColor: colors.danger },
  progressSkipped: { backgroundColor: colors.muted },
});

const stateLabels = {
  pending: 'Pending',
  active: 'Active',
  complete: 'Complete',
  failed: 'Failed',
  skipped: 'Skipped',
} satisfies Record<StagePipelineState, string>;

const nodeStateStyles = {
  pending: styles.nodePending,
  active: styles.nodeActive,
  complete: styles.nodeComplete,
  failed: styles.nodeFailed,
  skipped: styles.nodeSkipped,
} satisfies Record<StagePipelineState, stylex.StyleXStyles>;

const labelStateStyles = {
  pending: styles.labelPending,
  active: styles.labelActive,
  complete: styles.labelComplete,
  failed: styles.labelFailed,
  skipped: styles.labelSkipped,
} satisfies Record<StagePipelineState, stylex.StyleXStyles>;

const progressIndicatorTones = {
  pending: styles.progressPending,
  active: styles.progressActive,
  complete: styles.progressComplete,
  failed: styles.progressFailed,
  skipped: styles.progressSkipped,
} satisfies Record<StagePipelineState, stylex.StyleXStyles>;

function connectorStateStyle(state: StagePipelineState, isVertical: boolean): stylex.StyleXStyles {
  switch (state) {
    case 'complete':
      return styles.connectorComplete;
    case 'active':
      return styles.connectorActive;
    case 'failed':
      return styles.connectorFailed;
    case 'skipped':
      return isVertical ? styles.connectorSkippedVertical : styles.connectorSkippedHorizontal;
    case 'pending':
      return styles.connectorPending;
  }
}

function renderStageGlyph(state: StagePipelineState): ReactNode {
  switch (state) {
    case 'complete':
      return <Check size={12} strokeWidth={2.5} aria-hidden />;
    case 'active':
      return <LoaderCircle size={12} strokeWidth={2.25} aria-hidden {...stylex.props(styles.activeIcon)} />;
    case 'failed':
      return <X size={12} strokeWidth={2.5} aria-hidden />;
    case 'skipped':
      return <Minus size={12} strokeWidth={2.25} aria-hidden />;
    case 'pending':
      return null;
  }
}

type StageProgressProps = {
  readonly progress: NonNullable<StagePipelineStage['progress']>;
  readonly state: StagePipelineState;
};

function StageProgress({ progress, state }: StageProgressProps): ReactNode {
  const hasValidRange = Number.isFinite(progress.max) && progress.max > 0 && Number.isFinite(progress.value);
  const clampedValue = hasValidRange ? Math.min(Math.max(progress.value, 0), progress.max) : undefined;
  const percent = clampedValue !== undefined ? (clampedValue / progress.max) * 100 : 0;

  return (
    <div
      role="progressbar"
      aria-label={progress.label}
      aria-valuemin={0}
      aria-valuemax={hasValidRange ? progress.max : undefined}
      aria-valuenow={clampedValue}
      aria-valuetext={progress.label}
      {...stylex.props(styles.progressTrack, !hasValidRange && styles.progressUnknown)}
    >
      {hasValidRange && (
        <div
          {...stylex.props(styles.progressIndicator, progressIndicatorTones[state], styles.progressFill(`${percent}%`))}
        />
      )}
    </div>
  );
}

/**
 * Multi-stage workflow pipeline showing ordered progress across pending, active, complete, failed, and skipped stages.
 * Intentionally omits live-region announcements so frequent polling updates do not spam assistive technology.
 */
export function StagePipeline({ label, stages, orientation = 'horizontal' }: StagePipelineProps): ReactNode {
  const isVertical = orientation === 'vertical';

  return (
    <ol
      aria-label={label}
      data-mechane-stage-pipeline=""
      data-orientation={orientation}
      {...stylex.props(styles.list, isVertical ? styles.listVertical : styles.listHorizontal)}
    >
      {stages.map((stage, index) => {
        const isLast = index === stages.length - 1;
        const caption = stage.detail ?? stage.progress?.label;

        return (
          <li
            key={stage.id}
            aria-current={stage.state === 'active' ? 'step' : undefined}
            data-stage-id={stage.id}
            data-stage-state={stage.state}
            {...stylex.props(styles.item, isVertical ? styles.itemVertical : styles.itemHorizontal)}
          >
            <div aria-hidden {...stylex.props(styles.rail, isVertical ? styles.railVertical : styles.railHorizontal)}>
              <span data-stage-node="" {...stylex.props(styles.node, nodeStateStyles[stage.state])}>
                {renderStageGlyph(stage.state)}
              </span>
              {!isLast && (
                <span
                  data-stage-connector=""
                  {...stylex.props(
                    styles.connector,
                    isVertical ? styles.connectorVertical : styles.connectorHorizontal,
                    connectorStateStyle(stage.state, isVertical),
                  )}
                />
              )}
            </div>
            <div
              {...stylex.props(
                styles.body,
                isVertical ? styles.bodyVertical : styles.bodyHorizontal,
                isLast && styles.bodyLast,
              )}
            >
              <div {...stylex.props(styles.labelRow)}>
                <span {...stylex.props(styles.label, labelStateStyles[stage.state])}>{stage.label}</span>
                <span {...stylex.props(accessibility.hidden)}>{`, ${stateLabels[stage.state]}`}</span>
              </div>
              {caption !== undefined && caption.length > 0 && <span {...stylex.props(styles.detail)}>{caption}</span>}
              {stage.progress !== undefined && <StageProgress progress={stage.progress} state={stage.state} />}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
