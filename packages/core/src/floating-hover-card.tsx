import * as stylex from '@stylexjs/stylex';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { conditions, layers } from '../../foundations/src/constants.stylex.ts';
import { colors, radii, shadows, spacing, typography } from '../../foundations/src/tokens.stylex.ts';

export interface FloatingHoverContent {
  readonly primary: string;
  readonly secondary?: string | undefined;
}

interface AnchorRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly bottom: number;
}

interface HoverCardState {
  readonly content: FloatingHoverContent;
  readonly rect: AnchorRect;
  readonly isGliding: boolean;
}

export interface FloatingHoverCardProps {
  readonly state: HoverCardState | null;
}

export interface FloatingHoverController {
  readonly activeContent: FloatingHoverContent | null;
  readonly isOpen: boolean;
  readonly show: (anchor: HTMLElement, content: FloatingHoverContent) => void;
  readonly scheduleHide: () => void;
  readonly hideImmediate: () => void;
  readonly containerProps: { readonly onMouseLeave: () => void };
  readonly cardProps: FloatingHoverCardProps;
}

const LEAVE_GRACE_MS = 90;
const ANCHOR_GAP_PX = 8;
const VIEWPORT_MARGIN_PX = 12;
const INITIAL_CARD_WIDTH_PX = 240;
const INITIAL_CARD_HEIGHT_PX = 42;

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const styles = stylex.create({
  closed: { display: 'none', pointerEvents: 'none' },
  card: {
    position: 'fixed',
    top: 0,
    left: 0,
    boxSizing: 'border-box',
    pointerEvents: 'none',
    zIndex: layers.tooltip,
    display: 'grid',
    gap: spacing.xxs,
    maxWidth: 320,
    paddingBlock: spacing.xs,
    paddingInline: spacing.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    boxShadow: shadows.popup,
    color: colors.ink,
    fontFamily: typography.fontFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    fontVariantNumeric: 'tabular-nums',
    willChange: 'transform',
  },
  cardGlide: {
    transitionProperty: 'transform',
    transitionDuration: { default: '80ms', [conditions.reducedMotion]: '0ms' },
    transitionTimingFunction: 'ease-out',
  },
  cardTransform: (x: number, y: number) => ({ transform: `translate3d(${x}px, ${y}px, 0)` }),
  primary: {
    color: colors.ink,
    fontWeight: typography.strongWeight,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  secondary: {
    color: colors.muted,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    overflowWrap: 'anywhere',
  },
});

function readAnchorRect(anchor: HTMLElement): AnchorRect {
  const rect = anchor.getBoundingClientRect();

  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height, bottom: rect.bottom };
}

function resolveCardPosition(
  rect: AnchorRect,
  cardWidth: number,
  cardHeight: number,
): { readonly x: number; readonly y: number; readonly placement: 'above' | 'below' } {
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const maxLeft = Math.max(VIEWPORT_MARGIN_PX, viewportWidth - cardWidth - VIEWPORT_MARGIN_PX);
  const rawX = rect.left + rect.width / 2 - cardWidth / 2;
  const x = Math.round(Math.max(VIEWPORT_MARGIN_PX, Math.min(rawX, maxLeft)));

  const aboveY = rect.top - cardHeight - ANCHOR_GAP_PX;
  const placement = aboveY < VIEWPORT_MARGIN_PX ? 'below' : 'above';
  const y = Math.round(placement === 'below' ? rect.bottom + ANCHOR_GAP_PX : aboveY);

  return { x, y, placement };
}

/**
 * Shared hover/focus controller for dense micro-pips and matrix cells. Bridges gaps with a 90ms leave grace timer,
 * glides smoothly across neighbors once open, and dismisses cleanly on container exit, Escape, or scroll.
 */
export function useFloatingHoverCard(): FloatingHoverController {
  const [state, setState] = useState<HoverCardState | null>(null);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearLeaveTimer = useCallback(() => {
    if (leaveTimerRef.current !== null) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }, []);

  const show = useCallback(
    (anchor: HTMLElement, content: FloatingHoverContent) => {
      clearLeaveTimer();
      const rect = readAnchorRect(anchor);

      setState((previous) => ({ content, rect, isGliding: previous !== null }));
    },
    [clearLeaveTimer],
  );

  const scheduleHide = useCallback(() => {
    clearLeaveTimer();
    leaveTimerRef.current = setTimeout(() => {
      leaveTimerRef.current = null;
      setState(null);
    }, LEAVE_GRACE_MS);
  }, [clearLeaveTimer]);

  const hideImmediate = useCallback(() => {
    clearLeaveTimer();
    setState(null);
  }, [clearLeaveTimer]);

  useEffect(() => {
    return () => {
      clearLeaveTimer();
    };
  }, [clearLeaveTimer]);

  useEffect(() => {
    if (state === null || typeof window === 'undefined') {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        hideImmediate();
      }
    };

    const handleDismiss = (): void => {
      hideImmediate();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleDismiss, true);
    window.addEventListener('resize', handleDismiss);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleDismiss, true);
      window.removeEventListener('resize', handleDismiss);
    };
  }, [state, hideImmediate]);

  return {
    activeContent: state?.content ?? null,
    isOpen: state !== null,
    show,
    scheduleHide,
    hideImmediate,
    containerProps: { onMouseLeave: hideImmediate },
    cardProps: { state },
  };
}

/**
 * Continuous floating hover card anchored to hovered/focused dense targets. Portals to `document.body` while open so
 * container-query and scroll ancestors cannot clip or trap fixed coordinates.
 */
export function FloatingHoverCard({ state }: FloatingHoverCardProps): ReactNode {
  const cardRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<{ readonly width: number; readonly height: number }>({
    width: INITIAL_CARD_WIDTH_PX,
    height: INITIAL_CARD_HEIGHT_PX,
  });

  useIsomorphicLayoutEffect(() => {
    const node = cardRef.current;

    if (state === null || node === null) {
      return;
    }

    const box = node.getBoundingClientRect();

    if (box.width > 0 && box.height > 0) {
      setMeasured((current) =>
        current.width === Math.round(box.width) && current.height === Math.round(box.height)
          ? current
          : { width: Math.round(box.width), height: Math.round(box.height) },
      );
    }
  }, [state]);

  if (state === null) {
    return <div hidden aria-hidden data-mechane-hover-card="" data-open="false" {...stylex.props(styles.closed)} />;
  }

  const { x, y, placement } = resolveCardPosition(state.rect, measured.width, measured.height);
  const hasSecondary = state.content.secondary !== undefined && state.content.secondary.length > 0;

  const cardNode = (
    <div
      ref={cardRef}
      role="tooltip"
      data-mechane-hover-card=""
      data-open="true"
      data-placement={placement}
      {...stylex.props(styles.card, state.isGliding && styles.cardGlide, styles.cardTransform(x, y))}
    >
      <span data-hover-card-primary="" {...stylex.props(styles.primary)}>
        {state.content.primary}
      </span>
      {hasSecondary && (
        <span data-hover-card-secondary="" {...stylex.props(styles.secondary)}>
          {state.content.secondary}
        </span>
      )}
    </div>
  );

  if (typeof document !== 'undefined' && document.body !== null) {
    return createPortal(cardNode, document.body);
  }

  return cardNode;
}
