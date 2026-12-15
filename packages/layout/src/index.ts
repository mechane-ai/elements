export type { NonLoadingLabel } from '../../foundations/src/labels.ts';
export { WorkspacePage, WorkspacePagePlaceholder } from './workspace-page.tsx';
export type {
  Action,
  ActionConfirmation,
  ActionConsequence,
  ActionEmphasis,
  AlertSpec,
  CopyAction,
  DocumentSurfaceKind,
  Fact,
  ItemAction,
  LeafDocumentSurfaceKind,
  LocalAction,
  MutateAction,
  NavigationAction,
  NonRefreshLabel,
  PageAction,
  PageActionMenuItem,
  PageActions,
  PageBody,
  PageReadInput,
  SingleBody,
  StatusSpec,
  Surface,
  SurfaceBleed,
  SurfaceDescriptor,
  SyncVoid,
  TabSelectionProps,
  TwoOrThree,
  Value,
  ViewStatusNote,
  ViewTool,
  ViewTools,
  WorkspaceBreadcrumb,
  WorkspacePagePlaceholderProps,
  WorkspacePageProps,
  WorkspaceRouteTab,
  WorkspaceTab,
} from './workspace-page.tsx';
export { DevToolsBar, useDevToolsBar } from './devtools-bar.tsx';
export type {
  AppArea,
  AppShellProps,
  ShellAccountFooter,
  ShellNavigation,
  ShellScopeSwitcher,
  SidebarGroup,
  SidebarLink,
} from './app-shell.tsx';
export { AppShell } from './app-shell.tsx';
export { MechaneApp } from './mechane-app.tsx';
export type { MechaneAppProps, MechaneRoute } from './mechane-app.tsx';
export type { NavigationRailMenuProps } from './navigation-rail-menu.tsx';
export { PageInset } from './page-inset.tsx';
export type { PageInsetProps } from './page-inset.tsx';
export { ReadingColumn } from './reading-column.tsx';
export { FocusPage } from './focus-page.tsx';
export type { FocusPageProps, FocusSurfaceKind } from './focus-page.tsx';
export {
  InspectorRailContext,
  WorkbenchFooter,
  WorkbenchPage,
  WorkbenchScroll,
  useIsInspectorRail,
  workbenchSurface,
} from './workbench.tsx';
export type {
  DisclosureState,
  InspectorBody,
  InspectorSurfaceKind,
  WorkbenchBack,
  WorkbenchInspectorSpec,
  WorkbenchPageProps,
  WorkbenchPageSurfaceKind,
  WorkbenchPrimaryKind,
  WorkbenchSurfaceSpec,
} from './workbench.tsx';
export { readingSurface, sectionsSurface } from './surfaces.tsx';
export type { ReadingSection, ReadingSurfaceSpec, SectionsSurfaceSpec } from './surfaces.tsx';
export { RecordPage } from './record-page.tsx';
export type { RecordBack, RecordPageProps } from './record-page.tsx';
export type {
  NavigationLinkProps,
  SidebarBrandProps,
  SidebarSwitcherOption,
  SidebarSwitcherProps,
} from './sidebar.tsx';
export {
  Navigation,
  NavigationItem,
  NavigationLink,
  NavigationSection,
  SidebarBrand,
  SidebarFooter,
  SidebarLabel,
  SidebarSwitcher,
} from './sidebar.tsx';
export {
  PaneLayout,
  paneLayoutSurface,
  paneLayoutLimits,
  normalizePaneWeights,
  collectPaneLeaves,
  validatePaneLayout,
} from './pane-layout.tsx';
export type {
  PaneLayoutNode,
  PaneLeafNode,
  PaneSplitNode,
  PaneTabsNode,
  PaneSize,
  PaneRenderContext,
  PaneLayoutProps,
  PaneSurfaceKind,
  PaneLayoutSurfaceSpec,
} from './pane-layout.tsx';
