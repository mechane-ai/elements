import type { Action } from './action.ts';
import type { NonRefreshLabel } from './labels.ts';
import type { DocumentSurfaceKind, Surface, SurfaceKind } from './surface-descriptor.ts';

/** Static value or typed selector evaluated once page data is ready. */
export type Value<Data, Result> = Result | ((data: Data) => Result);

/** Evaluates a `Value<Data, Result>` selector against ready page data. */
export function resolveValue<Data, Result>(value: Value<Data, Result>, data: Data): Result {
  return typeof value === 'function' ? (value as (input: Data) => Result)(data) : value;
}

/** Bounded tuple of 0 to 4 items (used for inline record facts and summary metrics). */
export type UpToFour<T> = readonly [] | readonly [T] | readonly [T, T] | readonly [T, T, T] | readonly [T, T, T, T];

/** Bounded tuple of 1 to 4 items (used for explicit metric summaries). */
export type OneToFour<T> = readonly [T] | readonly [T, T] | readonly [T, T, T] | readonly [T, T, T, T];

/** Bounded tuple of 2 or 3 items (used for stacked `sectionsSurface` compositions). */
export type TwoOrThree<T> = readonly [T, T] | readonly [T, T, T];

/** Tuple requiring at least 2 items (used for tabs and multi-area navigation). */
export type TwoOrMore<T> = readonly [T, T, ...ReadonlyArray<T>];

/** Semantic tone shared across domain statuses and inline alerts. */
export type SemanticTone = 'neutral' | 'positive' | 'warning' | 'negative';

/** One inline fact displayed in a `SingleBody` identity strip (max 4). */
export type Fact<Data = void> = {
  readonly label: string;
  readonly value: Value<Data, string | number | null | undefined>;
  readonly tone?: Value<Data, SemanticTone | undefined> | undefined;
};

/** Resolved fact item with non-empty value and optional semantic tone. */
export type ResolvedFact = {
  readonly label: string;
  readonly value: string | number;
  readonly tone?: SemanticTone | undefined;
};

/** Resolves a list of `Fact<Data>` descriptors against ready data, omitting null/blank values while preserving `tone`. */
export function resolveFacts<Data>(
  facts: ReadonlyArray<Fact<Data>> | undefined,
  data: Data,
): ReadonlyArray<ResolvedFact> {
  if (facts === undefined || facts.length === 0) {
    return [];
  }

  const resolved: ResolvedFact[] = [];

  for (const fact of facts) {
    const value = resolveValue(fact.value, data);

    if (value === null || value === undefined || String(value).trim().length === 0) {
      continue;
    }

    const tone = fact.tone !== undefined ? resolveValue(fact.tone, data) : undefined;

    resolved.push({ label: fact.label, value, ...(tone !== undefined && { tone }) });
  }

  return resolved;
}

/** Domain status rendered in the page body's identity row (never in the 48px toolbar). */
export type StatusSpec = { readonly label: string; readonly tone: SemanticTone };

/** Inline alert callout displayed inside a page body (e.g. failed run or degraded upstream). */
export type AlertSpec<Label extends string = string> = {
  readonly title: string;
  readonly message?: string | undefined;
  readonly tone: 'neutral' | 'warning' | 'negative';
  readonly action?: Action<Label> | undefined;
};

/** Explicitly forbidden legacy slots rejected at compile time across all 5 page archetypes. */
export type RemovedPageSlots = {
  readonly children?: never;
  readonly content?: never;
  readonly items?: never;
  readonly bleed?: never;
  readonly metrics?: never;
  readonly hero?: never;
  readonly placeholder?: never;
  readonly description?: never;
  readonly aside?: never;
  readonly banner?: never;
  readonly header?: never;
};

/** Shared single-view body accepted by all pages and individual tabs. */
export type SingleBody<Data, Kind extends SurfaceKind = DocumentSurfaceKind> = RemovedPageSlots & {
  readonly kind: 'single';
  readonly surface: Surface<Kind, Data>;
  readonly facts?: UpToFour<Fact<Data>> | undefined;
  readonly summary?: Surface<'metrics', Data> | undefined;
  readonly properties?: Surface<'detail', Data> | undefined;
  readonly tools?: Value<Data, BoundedViewTools | undefined> | undefined;
  readonly tabs?: never;
};

/** Controlled or uncontrolled tab selection contract. */
export type TabSelectionControl<TabId extends string = string> =
  | { readonly selectedId: TabId; readonly onSelect: (tabId: TabId) => void; readonly defaultSelectedId?: never }
  | {
      readonly selectedId?: never;
      readonly defaultSelectedId?: TabId | undefined;
      readonly onSelect?: ((tabId: TabId) => void) | undefined;
    };

/** One local tab in a `TabbedBody`. Uses unified `{ id, label, body }` across every page archetype. */
export type PageTab<Data, Kind extends SurfaceKind = DocumentSurfaceKind, TabId extends string = string> = {
  readonly id: TabId;
  readonly label: string;
  readonly body: SingleBody<Data, Kind>;
};

/** One routed navigation tab in a `RouteTabsBody`. */
export type PageRouteTab<TabId extends string = string> = {
  readonly id: TabId;
  readonly label: string;
  readonly href: string;
};

/** Local tabbed body (`>= 2` tabs). Forbids facts/properties above the tab bar. */
export type TabbedBody<
  Data,
  Kind extends SurfaceKind = DocumentSurfaceKind,
  TabId extends string = string,
> = RemovedPageSlots &
  TabSelectionControl<TabId> & {
    readonly kind: 'tabs';
    readonly label: string;
    readonly tabs: TwoOrMore<PageTab<Data, Kind, TabId>>;
    readonly surface?: never;
    readonly facts?: never;
    readonly summary?: never;
    readonly properties?: never;
  };

/** Routed tabbed body (`>= 2` tabs) hosting one active `SingleBody`. */
export type RouteTabsBody<
  Data,
  Kind extends SurfaceKind = DocumentSurfaceKind,
  TabId extends string = string,
> = RemovedPageSlots & {
  readonly kind: 'route-tabs';
  readonly label: string;
  readonly tabs: TwoOrMore<PageRouteTab<TabId>>;
  readonly selectedId: TabId;
  readonly onNavigate?: ((tabId: TabId) => void) | undefined;
  readonly body: SingleBody<Data, Kind>;
  readonly surface?: never;
  readonly facts?: never;
  readonly summary?: never;
  readonly properties?: never;
};

/** Closed page body union shared across all 5 page archetypes. */
export type PageBody<Data, Kind extends SurfaceKind = DocumentSurfaceKind, TabId extends string = string> =
  | SingleBody<Data, Kind>
  | TabbedBody<Data, Kind, TabId>
  | RouteTabsBody<Data, Kind, TabId>;

/** Canonical toolbar menu item. */
export type PageActionMenuItem<Label extends string = string> = {
  readonly id: string;
  readonly label: Label & NonRefreshLabel<Label>;
  readonly meta?: string | undefined;
  readonly isSelected?: boolean | undefined;
  readonly separatorBefore?: boolean | undefined;
  readonly onSelect: () => void;
  readonly isDisabled?: boolean | undefined;
};

/** Canonical menu action for bounded page toolbars. */
export type MenuAction<Label extends string = string> = {
  readonly kind: 'menu';
  readonly label: Label & NonRefreshLabel<Label>;
  readonly items: ReadonlyArray<PageActionMenuItem<Label>>;
  readonly emphasis?: 'quiet' | 'outline' | undefined;
  readonly presentation?: 'label' | 'icon' | undefined;
  readonly isDisabled?: boolean | undefined;
};

/** Quiet non-interactive status note rendered inside an active-view tool strip (e.g. "Saved"). */
export type ViewStatusNote = { readonly kind: 'note'; readonly label: string };

/** Canonical page toolbar action (no `appearance: 'link'`, no `trailingIcon`, no `variant`/`tone` overrides). */
export type CanonicalPageAction<Label extends string = string> = Action<Label> | MenuAction<Label>;

/** Active-view tool item hosted in Bar 2 (when tabbed) or Bar 1 (when untabbed). */
export type ViewTool<Label extends string = string> = CanonicalPageAction<Label> | ViewStatusNote;

/** Bounded active-view tool list (0 to 4 items). */
export type BoundedViewTools<Label extends string = string> =
  | readonly []
  | readonly [ViewTool<Label>]
  | readonly [ViewTool<Label>, ViewTool<Label>]
  | readonly [ViewTool<Label>, ViewTool<Label>, ViewTool<Label>]
  | readonly [ViewTool<Label>, ViewTool<Label>, ViewTool<Label>, ViewTool<Label>];

/** Bounded toolbar action list (0 to 3 actions). */
export type BoundedPageActions<Label extends string = string> =
  | readonly []
  | readonly [CanonicalPageAction<Label>]
  | readonly [CanonicalPageAction<Label>, CanonicalPageAction<Label>]
  | readonly [CanonicalPageAction<Label>, CanonicalPageAction<Label>, CanonicalPageAction<Label>];
