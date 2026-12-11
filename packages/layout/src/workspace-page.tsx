import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import type { FreshnessState } from '../../feedback/src/freshness.tsx';
import type { PageRead } from '../../feedback/src/read-view.tsx';
import { Skeleton, SkeletonText } from '../../feedback/src/skeleton.tsx';
import type {
  AlertSpec,
  BoundedPageActions,
  PageBody,
  RemovedPageSlots,
  StatusSpec,
  Value,
} from '../../foundations/src/page-types.ts';
import type { DocumentSurfaceKind } from '../../foundations/src/surface-descriptor.ts';
import { pageGeometry, spacing } from '../../foundations/src/tokens.stylex.ts';
import { PageHost, renderCanonicalPageActions, wrapSurfaceBleed } from './page-host.tsx';
import type { PageBreadcrumb } from './page-host.tsx';
import { PageLayout } from './page-layout.tsx';

export type {
  Action,
  ActionConfirmation,
  ActionConsequence,
  ActionEmphasis,
  CopyAction,
  ItemAction,
  LocalAction,
  MutateAction,
  NavigationAction,
  SyncVoid,
} from '../../foundations/src/action.ts';
export type { NonRefreshLabel } from '../../foundations/src/labels.ts';
export type {
  AlertSpec,
  BoundedPageActions as PageActions,
  BoundedViewTools as ViewTools,
  CanonicalPageAction as PageAction,
  Fact,
  PageActionMenuItem,
  PageBody,
  PageRouteTab as WorkspaceRouteTab,
  PageTab as WorkspaceTab,
  SingleBody,
  StatusSpec,
  TabSelectionControl as TabSelectionProps,
  TwoOrThree,
  Value,
  ViewStatusNote,
  ViewTool,
} from '../../foundations/src/page-types.ts';
export type {
  DocumentSurfaceKind,
  LeafDocumentSurfaceKind,
  Surface,
  SurfaceBleed,
  SurfaceDescriptor,
} from '../../foundations/src/surface-descriptor.ts';
export type { PageBreadcrumb as WorkspaceBreadcrumb };
export { renderCanonicalPageActions as renderPageActions, wrapSurfaceBleed as wrapSurface };

/** Direct `read` inference slot: infers `Data` from `read` when supplied, defaulting `Data` to `void` when omitted. */
export type PageReadInput<Data> = { readonly read?: PageRead<Data> | undefined };

/** Unified props for `WorkspacePage` (analysis, charts, diagnostics, reports, settings). */
export type WorkspacePageProps<
  Data = void,
  TabId extends string = string,
  Label extends string = string,
> = RemovedPageSlots &
  PageReadInput<Data> & {
    readonly title: Value<NoInfer<Data>, string>;
    readonly breadcrumbs?: ReadonlyArray<PageBreadcrumb> | undefined;
    readonly actions?: Value<NoInfer<Data>, BoundedPageActions<Label>> | undefined;
    readonly status?: Value<NoInfer<Data>, StatusSpec | null> | undefined;
    readonly alert?: Value<NoInfer<Data>, AlertSpec<Label> | null> | undefined;
    readonly body: PageBody<NoInfer<Data>, DocumentSurfaceKind, TabId>;
    readonly freshness?: FreshnessState | undefined;
    readonly errorTitle?: string | undefined;
    readonly retryLabel?: string | undefined;
    readonly scrollRestorationId?: string | undefined;
    readonly facts?: never;
    readonly summary?: never;
    readonly properties?: never;
  };

/**
 * Primary workspace destination for analysis, charts, diagnostics, reports, and settings.
 * Accepts closed `Surface` descriptors only — never raw JSX nodes or legacy `content`/`bleed`/`placeholder` props.
 */
export function WorkspacePage<Data = void, TabId extends string = string, Label extends string = string>(
  props: WorkspacePageProps<Data, TabId, Label>,
): ReactNode {
  return (
    <PageHost
      archetype="workspace"
      title={props.title}
      read={props.read as PageRead<Data> | undefined}
      actions={props.actions as Value<Data, BoundedPageActions> | undefined}
      status={props.status}
      alert={props.alert as Value<Data, AlertSpec | null> | undefined}
      body={props.body}
      breadcrumbs={props.breadcrumbs}
      freshness={props.freshness}
      errorTitle={props.errorTitle}
      retryLabel={props.retryLabel}
      scrollRestorationId={props.scrollRestorationId}
    />
  );
}

const placeholderStyles = stylex.create({
  body: { display: 'flex', flexDirection: 'column', gap: spacing.lg, padding: pageGeometry.inset },
  bar: { height: 20, width: '32%' },
  block: { height: 220, width: '100%' },
});

export type WorkspacePagePlaceholderProps = { readonly titleWidth?: string | undefined };

/** Zero-CLS cold-start placeholder matching `WorkspacePage` header and body geometry before routes resolve. */
export function WorkspacePagePlaceholder({ titleWidth = '14ch' }: WorkspacePagePlaceholderProps): ReactNode {
  return (
    <PageLayout title={<SkeletonText width={titleWidth} />}>
      <div data-mechane-page="workspace" {...stylex.props(placeholderStyles.body)}>
        <Skeleton height={20} width="32%" />
        <Skeleton height={220} width="100%" />
      </div>
    </PageLayout>
  );
}
