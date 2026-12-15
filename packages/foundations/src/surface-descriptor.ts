import type { ReactNode } from 'react';

/**
 * Surface bleed mode owned by each surface family: `full` spans edge-to-edge (collections, tables), `inset` applies
 * standard page padding (charts, grids, details), and `reading` wraps content in a `ReadingColumn` for prose and forms.
 */
export type SurfaceBleed = 'full' | 'inset' | 'reading';

/** Closed semantic family identifier for a supported mechane surface descriptor. */
export type SurfaceKind =
  | 'collection'
  | 'chart'
  | 'detail'
  | 'metrics'
  | 'progress'
  | 'form'
  | 'reading'
  | 'calendar'
  | 'viewport'
  | 'content'
  | 'sections'
  | 'conversation'
  | 'panes'
  | 'workbench';

/** Non-composite document surfaces valid inside `WorkspacePage`, `RecordPage`, and `sectionsSurface`. */
export type LeafDocumentSurfaceKind =
  | 'collection'
  | 'chart'
  | 'detail'
  | 'metrics'
  | 'progress'
  | 'form'
  | 'reading'
  | 'calendar'
  | 'viewport'
  | 'content';

/** Document surfaces valid inside `WorkspacePage` and `RecordPage`. */
export type DocumentSurfaceKind = LeafDocumentSurfaceKind | 'sections';

declare const SURFACE_BRAND: unique symbol;

/**
 * Opaque surface descriptor issued exclusively by family surface factories (`collectionSurface`, `detailsSurface`,
 * `metricsSurface`, `chartSurface`, `matrixSurface`, `statusMatrixSurface`, `runProgressSurface`, `formSurface`,
 * `readingSurface`, `sectionsSurface`, `calendarSurface`, `contentSurface`, `viewportSurface`, `conversationSurface`,
 * `paneLayoutSurface`, `workbenchSurface`).
 *
 * Exposes no public `node`, `render`, `children`, `bleed`, or `hideHeader` properties; rendering and placeholder
 * geometry live in an internal `WeakMap` owned by `foundations`.
 */
export type Surface<Kind extends SurfaceKind = SurfaceKind, Data = unknown> = {
  readonly [SURFACE_BRAND]: (data: Data) => Kind;
};

/** Host context supplied by page/tab/workbench hosts when rendering an opaque `Surface`. */
export type SurfaceHostContext = {
  readonly surfaceId: string;
  readonly owner: 'page' | 'tab' | 'section' | 'pane' | 'workbench' | 'inspector' | 'read-view';
  readonly headingId?: string | undefined;
  readonly isTabSoleSurface: boolean;
  readonly isInspectorRail?: boolean | undefined;
};

/** Private render/placeholder record registered in `WeakMap` for each factory-issued `Surface`. */
export type SurfaceRenderRecord<Kind extends SurfaceKind = SurfaceKind, Data = unknown> = {
  readonly kind: Kind;
  readonly bleed: SurfaceBleed;
  readonly title?: string | undefined;
  readonly render: (data: Data, host: SurfaceHostContext) => ReactNode;
  readonly renderPlaceholder: (host: SurfaceHostContext) => ReactNode;
};

const SURFACE_REGISTRY = new WeakMap<object, SurfaceRenderRecord>();

/**
 * Internal factory used by mechane component families to mint an opaque `Surface<Kind, Data>`.
 * Not exported from public package entrypoints.
 */
export function createSurface<Kind extends SurfaceKind, Data = unknown>(
  record: SurfaceRenderRecord<Kind, Data>,
): Surface<Kind, Data> {
  const token = Object.freeze({}) as Surface<Kind, Data>;

  SURFACE_REGISTRY.set(token, record as SurfaceRenderRecord);

  return token;
}

/** Returns `true` when `value` is a genuine factory-issued `Surface` registered in the internal `WeakMap`. */
export function isSurface(value: unknown): value is Surface {
  return typeof value === 'object' && value !== null && SURFACE_REGISTRY.has(value);
}

/**
 * Resolves the private render record for a factory-issued `Surface`. Throws if a forged or foreign object is passed
 * (for example via `as any`), preventing arbitrary JSX from bypassing the closed descriptor boundary.
 */
export function resolveSurfaceRecord<Kind extends SurfaceKind = SurfaceKind, Data = unknown>(
  surface: Surface<Kind, Data>,
): SurfaceRenderRecord<Kind, Data> {
  if (typeof surface !== 'object' || surface === null) {
    throw new TypeError(
      'Invalid mechane surface: expected a descriptor created by a surface factory (collectionSurface, chartSurface, detailsSurface, etc.).',
    );
  }

  const record = SURFACE_REGISTRY.get(surface);

  if (record === undefined) {
    throw new TypeError(
      'Unregistered mechane surface descriptor: surfaces must be constructed by an official @mechane-ai/elements surface factory.',
    );
  }

  return record as SurfaceRenderRecord<Kind, Data>;
}

/** Canonical alias for `Surface` (kept for clear type documentation in `0.131.0`). */
export type SurfaceDescriptor<Kind extends SurfaceKind = SurfaceKind, Data = unknown> = Surface<Kind, Data>;
