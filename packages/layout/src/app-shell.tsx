import * as stylex from '@stylexjs/stylex';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Toaster } from '../../feedback/src/toast.tsx';
import { headerStyles } from '../../foundations/src/header-styles.ts';
import { ToasterMountedContext, useIsToasterMounted } from '../../foundations/src/toaster-context.tsx';
import { colors, pageGeometry, typography } from '../../foundations/src/tokens.stylex.ts';
import { SkipLink } from '../../navigation/src/index.ts';
import { Drawer } from '../../overlays/src/drawer.tsx';
import { frame, frameConditions } from './frame.stylex.ts';
import { NavigationRailMenu } from './navigation-rail-menu.tsx';
import type { NavigationRailMenuProps } from './navigation-rail-menu.tsx';
import { NavigationRailContext, RailFooterGroup, RailGroup, RailPlaceholderItem } from './navigation-rail.tsx';
import type { NavigationRailProps } from './navigation-rail.tsx';
import { ShellBottomBar } from './shell-bottom-bar.tsx';
import { Sidebar, SidebarAccountMenu, SidebarClose, SidebarContext, SidebarFooter } from './sidebar.tsx';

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

type RailFooter =
  | { readonly navigation?: Pick<NavigationRailProps, 'label' | 'links'>; readonly menu: NavigationRailMenuProps }
  | { readonly placeholder: { readonly linkIcon?: ReactNode; readonly menuIcon: ReactNode } };

function ShellRailFooter({ footer }: { readonly footer: RailFooter }): ReactNode {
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

export type AppShellSidebarFooter = ReactNode | { readonly menu: NavigationRailMenuProps };

function isSidebarFooterMenu(
  value: AppShellSidebarFooter | undefined,
): value is { readonly menu: NavigationRailMenuProps } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'menu' in value &&
    typeof value.menu === 'object' &&
    value.menu !== null &&
    'label' in value.menu
  );
}

function renderRailFreeFooter(
  sidebarFooter: AppShellSidebarFooter | undefined,
  footer: ReactNode,
  railFooter: RailFooter | undefined,
): ReactNode {
  const sidebarFooterNode =
    sidebarFooter === undefined || sidebarFooter === null ? null : isSidebarFooterMenu(sidebarFooter) ? (
      <SidebarAccountMenu {...sidebarFooter.menu} />
    ) : (
      sidebarFooter
    );

  const fallbackRailFooterNode =
    railFooter === undefined ? null : 'placeholder' in railFooter ? (
      <SidebarFooter layout="navigation">
        <RailPlaceholderItem>{railFooter.placeholder.menuIcon}</RailPlaceholderItem>
      </SidebarFooter>
    ) : (
      <SidebarAccountMenu {...railFooter.menu} />
    );

  const hasContent =
    sidebarFooterNode !== null || fallbackRailFooterNode !== null || (footer !== undefined && footer !== null);

  if (!hasContent) {
    return undefined;
  }

  return (
    <>
      {footer}
      {sidebarFooterNode}
      {fallbackRailFooterNode}
    </>
  );
}

export type AppShellProps = {
  readonly rail?: ReactNode;
  readonly railFooter?: RailFooter;
  readonly sidebarHeader?: ReactNode;
  readonly sidebar: ReactNode;
  /** Account menu or custom footer pinned to the bottom of the sidebar (works without a NavigationRail). */
  readonly sidebarFooter?: AppShellSidebarFooter | undefined;
  readonly footer?: ReactNode;
  readonly bottomBar?: ReactNode;
  readonly children: ReactNode;
  readonly mainId?: string;
  /** Suppress the built-in skip link (e.g. when a host renders its own skip link). Defaults to `false`. */
  readonly hideSkipLink?: boolean | undefined;
  /** Label for the built-in skip link. Defaults to `"Skip to content"`. */
  readonly skipLinkLabel?: string | undefined;
  /** Suppress the built-in `<Toaster />` mount (e.g. when a host mounts a customized default toaster). Defaults to `false`. */
  readonly hideToaster?: boolean | undefined;
  readonly shouldFocus?: boolean;
};

export function AppShell({
  rail,
  railFooter,
  sidebarHeader,
  sidebar,
  sidebarFooter,
  footer,
  bottomBar,
  children,
  mainId = 'app-content',
  hideSkipLink = false,
  skipLinkLabel = 'Skip to content',
  hideToaster = false,
  shouldFocus = false,
}: AppShellProps): ReactNode {
  const isToasterMountedInAncestor = useIsToasterMounted();
  const hasMountedToaster = isToasterMountedInAncestor || !hideToaster;
  const hasBottomBar = bottomBar !== undefined && bottomBar !== null && typeof bottomBar !== 'boolean';
  const hasRail = rail !== undefined && rail !== null;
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

  return (
    <SidebarContext.Provider
      value={{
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
        <div {...stylex.props(styles.shell)}>
          <div {...stylex.props(styles.workspace, hasBottomBar && styles.aboveBar)}>
            {hasRail && (
              <div
                hidden={shouldFocus}
                {...stylex.props(styles.sidebar, headerStyles.inlineEnd, styles.rail, shouldFocus && styles.hidden)}
              >
                <div {...stylex.props(styles.railBody)}>{rail}</div>
                {railFooter !== undefined && <ShellRailFooter footer={railFooter} />}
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
                header={sidebarHeader}
                footer={renderRailFreeFooter(sidebarFooter, footer, hasRail ? undefined : railFooter)}
              >
                {sidebar}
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
              header={sidebarHeader}
              navigationHeader={
                hasRail && <NavigationRailContext.Provider value="drawer">{rail}</NavigationRailContext.Provider>
              }
              footer={
                <>
                  {renderRailFreeFooter(sidebarFooter, footer, hasRail ? undefined : railFooter)}
                  {hasRail && railFooter !== undefined && (
                    <NavigationRailContext.Provider value="drawer">
                      <ShellRailFooter footer={railFooter} />
                    </NavigationRailContext.Provider>
                  )}
                </>
              }
              close={<SidebarClose />}
            >
              {sidebar}
            </Sidebar>
          </Drawer.Popup>
        </Drawer.Root>
      </ToasterMountedContext>
      {!hideToaster && <Toaster />}
    </SidebarContext.Provider>
  );
}
