import { createContext, useContext } from 'react';
import type { Context } from 'react';

/**
 * Internal chart header ownership context. Charts always render their own visible header row (`kind: 'self'`) unless
 * a recognized host (a sole-surface tab or article figure) explicitly supplies a real visible heading owner
 * (`kind: 'host'`) bound to that exact surface.
 */
export type ChartHeaderOwner =
  | { readonly kind: 'self' }
  | { readonly kind: 'host'; readonly surfaceId: string; readonly headingId: string };

const SELF_OWNER: ChartHeaderOwner = Object.freeze({ kind: 'self' });

export const ChartHeaderOwnerContext: Context<ChartHeaderOwner> = createContext<ChartHeaderOwner>(SELF_OWNER);

export function useChartHeaderOwner(): ChartHeaderOwner {
  return useContext(ChartHeaderOwnerContext);
}

/** Internal compatibility helper for sole-surface tab checks. */
export const TabSoleSurfaceContext: Context<boolean> = createContext<boolean>(false);

export function useIsTabSoleSurface(): boolean {
  const owner = useContext(ChartHeaderOwnerContext);
  const legacy = useContext(TabSoleSurfaceContext);

  return owner.kind === 'host' || legacy;
}
