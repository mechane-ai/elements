import * as stylex from '@stylexjs/stylex';
import type { ReactNode, Ref } from 'react';
import type { PlacementStyle } from '../../foundations/src/style-composition.ts';
import { colors, spacing, typography } from '../../foundations/src/tokens.stylex.ts';
import { useScrollTabIndex } from '../../foundations/src/use-scroll-tab-index.ts';
import { hasRenderableNode } from './has-renderable-node.ts';
import { viewerStyles } from './viewer-styles.ts';

export type ViewportAspectRatio = '16/9' | '16/10' | '4/3' | '1/1' | '16:9' | '4:3' | '1:1' | 'fill' | 'intrinsic';
export type ViewportFrameState = 'pending' | 'ready' | 'failed';

export type ViewportFrameProps = {
  /** Frame aspect ratio, `'fill'` to occupy the parent height, or `'intrinsic'` for unclipped natural flow. Defaults to `'16/9'`. */
  readonly aspectRatio?: ViewportAspectRatio;
  /** Leading header content, such as a title or status indicator. */
  readonly headerStart?: ReactNode;
  /** Trailing header content, such as view actions or controls. */
  readonly headerEnd?: ReactNode;
  /** Optional inline notice bar rendered below the header and above the stage. */
  readonly notice?: ReactNode;
  /** Readiness of the stage content. Defaults to `'ready'`. */
  readonly state?: ViewportFrameState;
  /** Centered overlay shown over the stage while `state` is `'pending'` or `'failed'`. */
  readonly placeholder?: ReactNode;
  /** Media, canvas, or embedded frame mounted inside the contained `inset: 0` stage slot. */
  readonly children: ReactNode;
  /** Accessible name applied to the stage region. */
  readonly label?: string;
  /** Optional ref attached directly to the `[data-mechane-viewport-stage]` container for resize measurement. */
  readonly stageRef?: Ref<HTMLDivElement> | undefined;
  readonly xstyle?: PlacementStyle;
};

const styles = stylex.create({
  root: { display: 'flex', flexDirection: 'column', boxSizing: 'border-box', width: '100%' },
  rootIntrinsic: { overflow: 'hidden' },
  rootFlow: { overflow: 'visible' },
  rootFill: { height: '100%', minHeight: 0, overflow: 'hidden' },
  headerStart: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    flex: '1 1 20ch',
    minWidth: 0,
    color: colors.ink,
    overflowWrap: 'anywhere',
  },
  headerEnd: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    marginInlineStart: 'auto',
    minWidth: 0,
  },
  notice: {
    minWidth: 0,
    paddingBlock: spacing.sm,
    paddingInline: spacing.md,
    borderBlockEndWidth: 1,
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: colors.line,
    backgroundColor: colors.surface,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    color: colors.muted,
    overflowWrap: 'anywhere',
  },
  stage: {
    position: 'relative',
    width: '100%',
    minWidth: 0,
    minHeight: 0,
    overflow: 'hidden',
    backgroundColor: colors.canvas,
  },
  stageIntrinsic: {
    position: 'relative',
    width: '100%',
    minWidth: 0,
    overflow: 'visible',
    backgroundColor: colors.canvas,
  },
  stageIntrinsicPending: { minHeight: 240 },
  ratio16x9: { aspectRatio: '16 / 9' },
  ratio16x10: { aspectRatio: '16 / 10' },
  ratio4x3: { aspectRatio: '4 / 3' },
  ratio1x1: { aspectRatio: '1 / 1' },
  ratioFill: { flex: 1, minHeight: 0 },
  content: {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    minWidth: 0,
    minHeight: 0,
    overflow: 'hidden',
  },
  contentIntrinsic: { position: 'relative', width: '100%', minWidth: 0 },
  overlay: {
    position: 'absolute',
    inset: 0,
    display: 'grid',
    placeItems: 'center',
    padding: spacing.lg,
    boxSizing: 'border-box',
    backgroundColor: colors.canvas,
    color: colors.muted,
    overflow: 'auto',
  },
});

const rootAspectStyles = {
  '16/9': styles.rootIntrinsic,
  '16:9': styles.rootIntrinsic,
  '16/10': styles.rootIntrinsic,
  '4/3': styles.rootIntrinsic,
  '4:3': styles.rootIntrinsic,
  '1/1': styles.rootIntrinsic,
  '1:1': styles.rootIntrinsic,
  'fill': styles.rootFill,
  'intrinsic': styles.rootFlow,
} satisfies Record<ViewportAspectRatio, stylex.StyleXStyles>;

const stageAspectStyles = {
  '16/9': styles.ratio16x9,
  '16:9': styles.ratio16x9,
  '16/10': styles.ratio16x10,
  '4/3': styles.ratio4x3,
  '4:3': styles.ratio4x3,
  '1/1': styles.ratio1x1,
  '1:1': styles.ratio1x1,
  'fill': styles.ratioFill,
  'intrinsic': styles.stageIntrinsic,
} satisfies Record<ViewportAspectRatio, stylex.StyleXStyles>;

function ViewportHeader({
  headerStart,
  headerEnd,
}: {
  readonly headerStart: ReactNode;
  readonly headerEnd: ReactNode;
}): ReactNode {
  const hasHeaderStart = hasRenderableNode(headerStart);
  const hasHeaderEnd = hasRenderableNode(headerEnd);

  return (
    <div {...stylex.props(viewerStyles.header)}>
      {hasHeaderStart && <div {...stylex.props(styles.headerStart)}>{headerStart}</div>}
      {hasHeaderEnd && <div {...stylex.props(styles.headerEnd)}>{headerEnd}</div>}
    </div>
  );
}

/**
 * Framed container for canvas, iframe, or custom media stages with an optional header bar, inline notice strip, and
 * pending or failed overlay. Isolates stage geometry inside an `inset: 0` wrapper so embedded content cannot expand
 * surrounding CSS Grid or flex tracks.
 */
export function ViewportFrame({
  aspectRatio = '16/9',
  headerStart,
  headerEnd,
  notice,
  state = 'ready',
  placeholder,
  children,
  label,
  stageRef,
  xstyle,
}: ViewportFrameProps): ReactNode {
  const overlayScroll = useScrollTabIndex<HTMLDivElement>();
  const hasHeaderStart = hasRenderableNode(headerStart);
  const hasHeaderEnd = hasRenderableNode(headerEnd);
  const hasHeader = hasHeaderStart || hasHeaderEnd;
  const hasNotice = hasRenderableNode(notice);
  const hasPlaceholder = hasRenderableNode(placeholder);
  const isOverlayVisible = state !== 'ready';
  const trimmedLabel = label?.trim();
  const hasAccessibleLabel = trimmedLabel !== undefined && trimmedLabel.length > 0;

  const overlayLabel = hasAccessibleLabel ? trimmedLabel : state === 'failed' ? 'Viewport error' : 'Viewport status';
  const resolvedOverlay = hasPlaceholder ? placeholder : state === 'failed' ? 'Viewport unavailable' : null;
  const isIntrinsic = aspectRatio === 'intrinsic';

  return (
    <div {...stylex.props(viewerStyles.root, styles.root, rootAspectStyles[aspectRatio], xstyle)}>
      {hasHeader && <ViewportHeader headerStart={headerStart} headerEnd={headerEnd} />}
      {hasNotice && <div {...stylex.props(styles.notice)}>{notice}</div>}
      <div
        role={!isOverlayVisible && hasAccessibleLabel ? 'region' : undefined}
        aria-label={!isOverlayVisible && hasAccessibleLabel ? trimmedLabel : undefined}
        aria-busy={state === 'pending' || undefined}
        data-state={state}
        data-aspect-ratio={aspectRatio}
        {...stylex.props(
          isIntrinsic ? styles.stageIntrinsic : styles.stage,
          !isIntrinsic && stageAspectStyles[aspectRatio],
          isIntrinsic && isOverlayVisible && styles.stageIntrinsicPending,
        )}
      >
        <div
          ref={stageRef}
          data-mechane-viewport-stage=""
          aria-hidden={isOverlayVisible || undefined}
          inert={isOverlayVisible}
          {...stylex.props(isIntrinsic ? styles.contentIntrinsic : styles.content)}
        >
          {children}
        </div>
        {isOverlayVisible && (
          <div
            ref={overlayScroll.ref}
            role="region"
            aria-label={overlayLabel}
            tabIndex={overlayScroll.tabIndex}
            {...stylex.props(viewerStyles.scrollRegion, styles.overlay)}
          >
            {resolvedOverlay}
          </div>
        )}
      </div>
    </div>
  );
}
