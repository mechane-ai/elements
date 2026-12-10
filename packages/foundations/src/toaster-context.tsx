import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';

/**
 * Shared context indicating an ancestor (for example `AppShell`) already mounts the default `<Toaster />`. Lives in
 * `foundations` so `feedback` (`Toaster`) and `layout` (`AppShell`) can coordinate without circular imports.
 */
export const ToasterMountedContext = createContext<boolean>(false);

/** Returns `true` when an ancestor already marks the default `<Toaster />` as mounted. */
export function useIsToasterMounted(): boolean {
  return useContext(ToasterMountedContext);
}

const mountedDefaultToasters = new Set<symbol>();
const defaultToasterListeners = new Set<() => void>();

function notifyDefaultToasterListeners(): void {
  for (const listener of defaultToasterListeners) {
    listener();
  }
}

function subscribeDefaultToaster(listener: () => void): () => void {
  defaultToasterListeners.add(listener);

  return () => {
    defaultToasterListeners.delete(listener);
  };
}

function getActiveDefaultToasterOwner(): symbol | null {
  for (const owner of mountedDefaultToasters) {
    return owner;
  }

  return null;
}

function getServerDefaultToasterOwner(): symbol | null {
  return null;
}

/**
 * Deduplicates sibling default (unscoped) `<Toaster />` instances so an app that mounts `<Toaster />` alongside
 * `<AppShell>` never renders duplicate toast containers. Scoped toasters (`isDefault === false`) always render.
 */
export function useDefaultToasterOwnership(isDefault: boolean): boolean {
  const [ownerToken] = useState(() => Symbol('mechane.defaultToaster'));
  const activeOwner = useSyncExternalStore(
    subscribeDefaultToaster,
    getActiveDefaultToasterOwner,
    getServerDefaultToasterOwner,
  );

  useEffect(() => {
    if (!isDefault) {
      return undefined;
    }

    const hadOwner = mountedDefaultToasters.size > 0;
    mountedDefaultToasters.add(ownerToken);

    if (!hadOwner) {
      notifyDefaultToasterListeners();
    }

    return () => {
      const wasActiveOwner = getActiveDefaultToasterOwner() === ownerToken;
      mountedDefaultToasters.delete(ownerToken);

      if (wasActiveOwner) {
        notifyDefaultToasterListeners();
      }
    };
  }, [isDefault, ownerToken]);

  if (!isDefault) {
    return true;
  }

  return activeOwner === null || activeOwner === ownerToken;
}
