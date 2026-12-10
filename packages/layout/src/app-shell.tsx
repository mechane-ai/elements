import * as stylex from '@stylexjs/stylex';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Toaster } from '../../feedback/src/toast.tsx';
import type { SyncVoid } from '../../foundations/src/action.ts';
import { headerStyles } from '../../foundations/src/header-styles.ts';
import type { TwoOrMore } from '../../foundations/src/page-types.ts';
import { ToasterMountedContext, useIsToasterMounted } from '../../foundations/src/toaster-context.tsx';
import { colors, pageGeometry, typography } from '../../foundations/src/tokens.stylex.ts';
import { isCurrentPageClick, SkipLink } from '../../navigation/src/index.ts';
import { Drawer } from '../../overlays/src/drawer.tsx';
import { frame, frameConditions } from './frame.stylex.ts';
import { NavigationRailMenu } from './navigation-rail-menu.tsx';
import type { NavigationRailMenuProps } from './navigation-rail-menu.tsx';
import {
  NavigationRail,
  NavigationRailContext,
  RailFooterGroup,
  RailGroup,
  RailPlaceholderItem,
} from './navigation-rail.tsx';
import type { NavigationRailProps } from './navigation-rail.tsx';
import { ShellBottomBar } from './shell-bottom-bar.tsx';
import {
  Navigation,
  NavigationItem,
  NavigationLink,
  NavigationSection,
  Sidebar,
  SidebarAccountMenu,
  SidebarBrand,
  SidebarClose,
  SidebarContext,
  SidebarFooter,
  SidebarSwitcher,
} from './sidebar.tsx';
import type { SidebarSwitcherOption } from './sidebar.tsx';

const styles = stylex.create({
  shell: {
    boxSizing: 'border-box',
    height: '100dvh',
    overflow: 'hidden',
    display: 'grid',
    gridTemplateRows: 'minmax(0, 1fr) auto',
    gridTemplateColumns: 'minmax(0, 1fr)',
    backgroundColor: colors.surface,
    color: colors.ink,
    fontFamily: typography.fontFamily,
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
    WebkitFontSmoothing: 'antialiased',
  },
  workspace: { display: 'flex', minWidth: 0, minHeight: 0 },
  aboveBar: { '--mechane-workspace-safe-area-bottom': '0px' },
  sidebar: {
    boxSizing: 'border-box',
    display: { default: 'flex', [frameConditions.sidebarMobile]: 'none' },
    flexDirection: 'column',
    backgroundColor: colors.surface,
    position: 'sticky',
    top: 0,
    width: frame.sidebarWidth,
    flexShrink: 0,
    minHeight: 0,
    minWidth: 0,
  },
  collapsed: { width: pageGeometry.toolbarHeight },
  secondary: { width: `calc(${frame.sidebarWidth} - ${pageGeometry.toolbarHeight})` },
  rail: { width: pageGeometry.toolbarHeight },
  railBody: { flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehaviorY: 'contain' },
  railFooter: {
    flexShrink: 0,
    paddingBottom: 'var(--mechane-workspace-safe-area-bottom, env(safe-area-inset-bottom, 0px))',
  },
  hidden: { display: 'none' },
  main: {
    minWidth: 0,
    minHeight: 0,
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    overflowY: 'auto',
    overscrollBehaviorY: 'none',
  },
  drawer: { width: frame.sidebarWidth, maxWidth: 'calc(100vw - 48px)' },
});

/** One navigation destination inside a `SidebarGroup`. */
export type SidebarLink = {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly icon?: ReactNode;
  readonly isSelected?: boolean | undefined;
  readonly isDisabled?: boolean | undefined;
};

/** One named or unnamed group of navigation links rendered inside an `AppArea` sidebar. */
export type SidebarGroup = { readonly label?: string | undefined; readonly links: ReadonlyArray<SidebarLink> };

/**
 * One application area coupling a rail destination to the exact sidebar groups displayed when that area is active.
 * `AppShell` renders only the active area's `groups`, making disconnected rail/sidebar compositions impossible.
 */
export type AppArea<Id extends string = string> = {
  readonly id: Id;
  readonly label: string;
  readonly icon: ReactNode;
  readonly href: string;
  readonly groups: ReadonlyArray<SidebarGroup>;
};

/**
 * Discriminated shell navigation contract:
 * - `kind: 'single'` renders a clean rail-free sidebar for single-area apps.
 * - `kind: 'areas'` requires at least 2 distinct areas and a canonical `currentAreaId` derived from route metadata,
 *   automatically deriving BOTH the navigation rail and the active area's sidebar from that single definition.
 */
export type ShellNavigation<Id extends string = string> =
  | { readonly kind: 'single'; readonly area: AppArea<Id> }
  | { readonly kind: 'areas'; readonly areas: TwoOrMore<AppArea<Id>>; readonly currentAreaId: NoInfer<Id> };

/** Optional workspace/scope switcher rendered inside the 48px sidebar header. */
export type ShellScopeSwitcher<Value extends string = string> = {
  readonly label: string;
  readonly title: string;
  readonly icon?: ReactNode;
  readonly value: Value;
  readonly options: ReadonlyArray<SidebarSwitcherOption<Value>>;
  readonly onSelect: (value: Value) => void;
};

/** Global account/settings footer pinned to the bottom of the shell. */
export type ShellAccountFooter =
  | {
      readonly navigation?: Pick<NavigationRailProps, 'label' | 'links'> | undefined;
      readonly menu: NavigationRailMenuProps;
    }
  | { readonly placeholder: { readonly linkIcon?: ReactNode; readonly menuIcon: ReactNode } };

function ShellRailFooter({ footer }: { readonly footer: ShellAccountFooter }): ReactNode {
  return (
    <div {...stylex.props(styles.railFooter)}>
      <RailFooterGroup>
        {'placeholder' in footer ? (
          <>
            {footer.placeholder.linkIcon !== undefined && (
              <RailPlaceholderItem>{footer.placeholder.linkIcon}</RailPlaceholderItem>
            )}
            <RailPlaceholderItem>{footer.placeholder.menuIcon}</RailPlaceholderItem>
          </>
        ) : (
          <>
            {footer.navigation !== undefined && <RailGroup {...footer.navigation} isFooter />}
            <NavigationRailMenu {...footer.menu} />
          </>
        )}
      </RailFooterGroup>
    </div>
  );
}

function renderRailFreeAccountFooter(footer: ShellAccountFooter | undefined): ReactNode {
  if (footer === undefined) {
    return undefined;
  }

  if ('placeholder' in footer) {
    return (
      <SidebarFooter layout="navigation">
        <RailPlaceholderItem>{footer.placeholder.menuIcon}</RailPlaceholderItem>
      </SidebarFooter>
    );
  }

  return <SidebarAccountMenu {...footer.menu} />;
}

function validateAndResolveArea<Id extends string>(
  navigation: ShellNavigation<Id>,
): { readonly activeArea: AppArea<Id>; readonly railAreas: ReadonlyArray<AppArea<Id>> | null } {
  if (navigation.kind === 'single') {
    return { activeArea: navigation.area, railAreas: null };
  }

  const seenIds = new Set<string>();

  for (const area of navigation.areas) {
    if (seenIds.has(area.id)) {
      throw new Error(`AppShell navigation.areas contains duplicate area id "${area.id}". Area IDs must be unique.`);
    }

    seenIds.add(area.id);
  }

  const activeArea = navigation.areas.find((area) => area.id === navigation.currentAreaId);

  if (activeArea === undefined) {
    throw new Error(
      `AppShell navigation.currentAreaId "${navigation.currentAreaId}" does not match any area in navigation.areas (${navigation.areas.map((a) => a.id).join(', ')}).`,
    );
  }

  return { activeArea, railAreas: navigation.areas };
}

function renderAreaSidebar<Id extends string>(
  area: AppArea<Id>,
  onNavigate: ((href: string) => SyncVoid) | undefined,
): ReactNode {
  return (
    <div data-mechane-sidebar-area={area.id}>
      <Navigation label={area.label}>
        {area.groups.map((group, groupIndex) => {
          const items = group.links.map((link) =>
            link.isDisabled === true ? (
              <NavigationItem key={link.id} disabled icon={link.icon}>
                {link.label}
              </NavigationItem>
            ) : (
              <NavigationLink
                key={link.id}
                href={link.href}
                isSelected={link.isSelected === true}
                icon={link.icon}
                {...(onNavigate !== undefined && { onNavigate: () => onNavigate(link.href) })}
              >
                {link.label}
              </NavigationLink>
            ),
          );

          return group.label !== undefined ? (
            <NavigationSection key={group.label} label={group.label}>
              {items}
            </NavigationSection>
          ) : (
            <div key={`group-${groupIndex}`}>{items}</div>
          );
        })}
      </Navigation>
    </div>
  );
}

export type AppShellProps<Id extends string = string, ScopeValue extends string = string> = {
  /** Plain product name (e.g. `"Arena"`, `"Training"`). Derived into `SidebarBrand` / `SidebarSwitcher`. */
  readonly appName: string;
  /** Optional product icon shown in the 48px sidebar brand header when no `scope` switcher is provided. */
  readonly appIcon?: ReactNode;
  /** Coupled single-area or multi-area shell navigation. Derives rail + active sidebar from one definition. */
  readonly navigation: ShellNavigation<Id>;
  /** Router navigation callback invoked on plain left-click of area and sidebar links. */
  readonly onNavigate?: ((href: string) => SyncVoid) | undefined;
  /** Optional workspace/scope switcher pinned to the 48px sidebar header. */
  readonly scope?: ShellScopeSwitcher<ScopeValue> | undefined;
  /** Global account/settings footer pinned to the bottom of the rail (or sidebar in rail-free mode). */
  readonly accountFooter?: ShellAccountFooter | undefined;
  /** Optional persistent bottom bar (e.g. `DevToolsBar`). */
  readonly bottomBar?: ReactNode;
  readonly children: ReactNode;
  readonly mainId?: string | undefined;
  /** Suppress the built-in skip link (e.g. when a host renders its own skip link). Defaults to `false`. */
  readonly hideSkipLink?: boolean | undefined;
  /** Label for the built-in skip link. Defaults to `"Skip to content"`. */
  readonly skipLinkLabel?: string | undefined;
  /** Suppress the built-in `<Toaster />` mount (e.g. when a host mounts a customized default toaster). Defaults to `false`. */
  readonly hideToaster?: boolean | undefined;
  readonly shouldFocus?: boolean | undefined;
  /** Forbidden legacy disconnected props — use `navigation` instead. */
  readonly rail?: never;
  readonly sidebar?: never;
  readonly sidebarHeader?: never;
  readonly sidebarFooter?: never;
  readonly railFooter?: never;
  readonly footer?: never;
};

export function AppShell<Id extends string = string, ScopeValue extends string = string>({
  appName,
  appIcon,
  navigation,
  onNavigate,
  scope,
  accountFooter,
  bottomBar,
  children,
  mainId = 'app-content',
  hideSkipLink = false,
  skipLinkLabel = 'Skip to content',
  hideToaster = false,
  shouldFocus = false,
}: AppShellProps<Id, ScopeValue>): ReactNode {
  const isToasterMountedInAncestor = useIsToasterMounted();
  const hasMountedToaster = isToasterMountedInAncestor || !hideToaster;
  const hasBottomBar = bottomBar !== undefined && bottomBar !== null && typeof bottomBar !== 'boolean';
  const { activeArea, railAreas } = validateAndResolveArea(navigation);
  const hasRail = railAreas !== null;
  const [isExpanded, setIsExpanded] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const shouldHideSidebar = shouldFocus || (hasRail && !isExpanded);
  const [drawerController] = useState(() => Drawer.createController());
  const sidebarId = useId();
  const navigationToggleRef = useRef<HTMLButtonElement>(null);
  const mobileNavigationToggleRef = useRef<HTMLButtonElement>(null);
  const drawerPopupRef = useRef<HTMLDivElement>(null);
  const didNavigate = useRef(false);

  useEffect(() => {
    const desktop = globalThis.matchMedia(frameConditions.sidebarDesktopQuery);

    function closeOnDesktop(): void {
      if (desktop.matches) {
        setIsOpen(false);
      }
    }

    desktop.addEventListener('change', closeOnDesktop);

    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const railNode =
    railAreas === null ? null : (
      <NavigationRail
        label="Primary"
        links={railAreas.map((area) => ({
          label: area.label,
          icon: area.icon,
          href: area.href,
          isCurrent: area.id === activeArea.id,
          onClick: (event) => {
            if (onNavigate === undefined || event.defaultPrevented || !isCurrentPageClick(event)) {
              return;
            }

            event.preventDefault();
            onNavigate(area.href);
          },
        }))}
      />
    );

  const sidebarHeaderNode =
    scope !== undefined ? (
      <SidebarSwitcher
        label={scope.label}
        title={scope.title}
        icon={scope.icon ?? appIcon}
        value={scope.value}
        options={scope.options}
        onSelect={scope.onSelect}
      />
    ) : (
      <SidebarBrand title={appName} icon={appIcon} />
    );

  const sidebarBodyNode = renderAreaSidebar(activeArea, onNavigate);

  return (
    <SidebarContext.Provider
      value={{
        appName,
        isFocusMode: shouldFocus,
        isExpanded,
        sidebarId,
        drawerController,
        navigationToggleRef,
        mobileNavigationToggleRef,
        onToggle: () => setIsExpanded((expanded) => !expanded),
        onNavigate: () => {
          didNavigate.current = isOpen;

          setIsOpen(false);
        },
      }}
    >
      {!hideSkipLink && <SkipLink href={`#${mainId}`}>{skipLinkLabel}</SkipLink>}
      <ToasterMountedContext value={hasMountedToaster}>
        <div data-mechane-shell="" data-mechane-active-area={activeArea.id} {...stylex.props(styles.shell)}>
          <div {...stylex.props(styles.workspace, hasBottomBar && styles.aboveBar)}>
            {hasRail && (
              <div
                hidden={shouldFocus}
                data-mechane-rail=""
                {...stylex.props(styles.sidebar, headerStyles.inlineEnd, styles.rail, shouldFocus && styles.hidden)}
              >
                <div {...stylex.props(styles.railBody)}>{railNode}</div>
                {accountFooter !== undefined && <ShellRailFooter footer={accountFooter} />}
              </div>
            )}
            <aside
              id={sidebarId}
              aria-label="Navigation"
              hidden={shouldHideSidebar}
              {...stylex.props(
                styles.sidebar,
                headerStyles.inlineEnd,
                hasRail && styles.secondary,
                !hasRail && !isExpanded && styles.collapsed,
                shouldHideSidebar && styles.hidden,
              )}
            >
              <Sidebar
                header={sidebarHeaderNode}
                footer={hasRail ? undefined : renderRailFreeAccountFooter(accountFooter)}
              >
                {sidebarBodyNode}
              </Sidebar>
            </aside>
            <main id={mainId} tabIndex={-1} {...stylex.props(styles.main)}>
              {children}
            </main>
          </div>
          {hasBottomBar && <ShellBottomBar>{bottomBar}</ShellBottomBar>}
        </div>
        {/* Screen dialogs must not inherit the navigation drawer's modal context. */}
        <Drawer.Root controller={drawerController} open={isOpen && !shouldFocus} onOpenChange={setIsOpen}>
          <Drawer.Backdrop />
          <Drawer.Popup
            ref={drawerPopupRef}
            xstyle={styles.drawer}
            finalFocus={() => {
              if (didNavigate.current) {
                didNavigate.current = false;

                const main = document.querySelector<HTMLElement>(`#${CSS.escape(mainId)}`);
                const focused = document.activeElement;

                if (focused instanceof HTMLElement) {
                  const dialog = focused.closest('[role="dialog"], [role="alertdialog"]');

                  if (dialog !== null && dialog !== drawerPopupRef.current) {
                    return focused;
                  }
                }

                if (focused instanceof HTMLElement && main?.contains(focused) === true) {
                  return focused;
                }

                return main;
              }

              if (globalThis.matchMedia(frameConditions.sidebarDesktopQuery).matches) {
                return navigationToggleRef.current;
              }

              return mobileNavigationToggleRef.current;
            }}
          >
            <Drawer.Title isVisuallyHidden>Navigation</Drawer.Title>
            <Sidebar
              header={sidebarHeaderNode}
              navigationHeader={
                hasRail && <NavigationRailContext.Provider value="drawer">{railNode}</NavigationRailContext.Provider>
              }
              footer={
                hasRail && accountFooter !== undefined ? (
                  <NavigationRailContext.Provider value="drawer">
                    <ShellRailFooter footer={accountFooter} />
                  </NavigationRailContext.Provider>
                ) : (
                  renderRailFreeAccountFooter(accountFooter)
                )
              }
              close={<SidebarClose />}
            >
              {sidebarBodyNode}
            </Sidebar>
          </Drawer.Popup>
        </Drawer.Root>
        {!hideToaster && !isToasterMountedInAncestor && <Toaster />}
      </ToasterMountedContext>
    </SidebarContext.Provider>
  );
}
