import { createContext, useContext } from 'react';
import type { Context } from 'react';

/**
 * Marks a sole primary surface hosted directly inside a named tab (`WorkspacePage` or `RecordPage.View`). Charts
 * reading this context automatically suppress their redundant visible title while preserving the accessible label.
 */
export const TabSoleSurfaceContext: Context<boolean> = createContext<boolean>(false);

/** Returns `true` when the component is the sole surface inside a named tab. */
export function useIsTabSoleSurface(): boolean {
  return useContext(TabSoleSurfaceContext);
}
