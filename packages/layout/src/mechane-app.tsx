import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { LoadingScope } from '../../feedback/src/async-region.tsx';
import { Toaster } from '../../feedback/src/toast.tsx';
import type { SyncVoid } from '../../foundations/src/action.ts';
import type { TwoOrMore } from '../../foundations/src/page-types.ts';
import { ThemeProvider } from '../../foundations/src/theme.tsx';
import type { ThemePreference } from '../../foundations/src/theme.tsx';
import { ToasterMountedContext, useIsToasterMounted } from '../../foundations/src/toaster-context.tsx';
import { AppShell } from './app-shell.tsx';
import type { AppArea, ShellAccountFooter, ShellNavigation, ShellScopeSwitcher } from './app-shell.tsx';

export type MechaneRoute<AreaId extends string = string> = {
  /** Stable route identity key used to reset `LoadingScope` timing cleanly across navigations. */
  readonly key: string;
  /** Matched area ID, or `null` for focused destinations (`FocusPage`) rendered without the shell frame. */
  readonly areaId: AreaId | null;
  /** Cold-loading fallback title before the active page resolves its own `title`. */
  readonly title: string;
};

type MechaneAppContextValue = {
  readonly appName: string;
  readonly locale: string;
  readonly setPageTitle: (title: string | null) => void;
};

const MechaneAppContext = createContext<MechaneAppContextValue | null>(null);

export function useMechaneAppContext(): MechaneAppContextValue | null {
  return useContext(MechaneAppContext);
}

export type MechaneAppProps<AreaId extends string = string, ScopeValue extends string = string> = {
  /** Plain product name (e.g. `"Arena"`, `"Training"`). */
  readonly name: string;
  /** Optional product icon shown in the sidebar header. */
  readonly icon?: ReactNode;
  /**
   * One area (rail-free sidebar) or `>= 2` areas (coupled navigation rail + area-scoped sidebar).
   */
  readonly areas: readonly [AppArea<AreaId>] | TwoOrMore<AppArea<AreaId>>;
  /** Canonical active route metadata supplied by the router adapter. */
  readonly route: MechaneRoute<NoInfer<AreaId>>;
  /** Router navigation callback invoked on plain left-click of rail and sidebar links. */
  readonly onNavigate?: ((href: string) => SyncVoid) | undefined;
  /** Optional workspace/scope switcher pinned to the 48px sidebar header. */
  readonly scope?: ShellScopeSwitcher<ScopeValue> | undefined;
  /** Global account/settings footer pinned to the bottom of the rail or sidebar. */
  readonly accountFooter?: ShellAccountFooter | undefined;
  /** Optional persistent bottom bar (e.g. `DevToolsBar`). */
  readonly bottomBar?: ReactNode;
  /** BCP-47 locale inherited by charts and formatters. Defaults to `'en-US'`. */
  readonly locale?: string | undefined;
  /** Built-in theme provider configuration. */
  readonly theme?: {
    readonly defaultPreference?: ThemePreference | undefined;
    readonly storageKey?: string | undefined;
  };
  /**
   * Coordinates `document.title` as `"<PageTitle> — <AppName>"` (or `"<AppName>"` when identical).
   * Pass `false` when an SSR framework owns document metadata. Defaults to `true`.
   */
  readonly manageDocumentTitle?: boolean | undefined;
  readonly children: ReactNode;
};

function MechaneAppInner<AreaId extends string, ScopeValue extends string>({
  name,
  icon,
  areas,
  route,
  onNavigate,
  scope,
  accountFooter,
  bottomBar,
  locale = 'en-US',
  manageDocumentTitle = true,
  children,
}: Omit<MechaneAppProps<AreaId, ScopeValue>, 'theme'>): ReactNode {
  const [resolvedPageTitle, setResolvedPageTitle] = useState<string | null>(null);
  const isToasterMountedInAncestor = useIsToasterMounted();

  const setPageTitle = useCallback((next: string | null) => {
    setResolvedPageTitle(next);
  }, []);

  useEffect(() => {
    if (!manageDocumentTitle || typeof document === 'undefined') {
      return;
    }

    const activeTitle = (resolvedPageTitle ?? route.title).trim();

    document.title =
      activeTitle.length === 0 || activeTitle.toLowerCase() === name.trim().toLowerCase()
        ? name.trim()
        : `${activeTitle} — ${name.trim()}`;
  }, [manageDocumentTitle, name, resolvedPageTitle, route.title]);

  const contextValue = useMemo<MechaneAppContextValue>(
    () => ({ appName: name, locale, setPageTitle }),
    [locale, name, setPageTitle],
  );

  // Focused destinations (`areaId === null`) render without AppShell so `<FocusPage>` owns `<main>` without nesting.
  if (route.areaId === null) {
    return (
      <MechaneAppContext value={contextValue}>
        <ToasterMountedContext value={true}>
          <LoadingScope identity={route.key}>{children}</LoadingScope>
          {!isToasterMountedInAncestor && <Toaster />}
        </ToasterMountedContext>
      </MechaneAppContext>
    );
  }

  const navigation: ShellNavigation<AreaId> =
    areas.length === 1
      ? { kind: 'single', area: areas[0] }
      : { kind: 'areas', areas: areas as TwoOrMore<AppArea<AreaId>>, currentAreaId: route.areaId };

  return (
    <MechaneAppContext value={contextValue}>
      <AppShell
        appName={name}
        appIcon={icon}
        navigation={navigation}
        onNavigate={onNavigate}
        scope={scope}
        accountFooter={accountFooter}
        bottomBar={bottomBar}
      >
        <LoadingScope identity={route.key}>{children}</LoadingScope>
      </AppShell>
    </MechaneAppContext>
  );
}

/**
 * Single recommended application root for `@mechane-ai/elements` apps. Owns `ThemeProvider`, `Toaster`, `SkipLink`,
 * `LoadingScope` (keyed by `route.key`), coupled rail/sidebar navigation, and `document.title` coordination.
 */
export function MechaneApp<AreaId extends string = string, ScopeValue extends string = string>({
  theme,
  ...rest
}: MechaneAppProps<AreaId, ScopeValue>): ReactNode {
  return (
    <ThemeProvider
      {...(theme?.defaultPreference !== undefined && { defaultPreference: theme.defaultPreference })}
      {...(theme?.storageKey !== undefined && { storageKey: theme.storageKey })}
    >
      <MechaneAppInner {...rest} />
    </ThemeProvider>
  );
}
