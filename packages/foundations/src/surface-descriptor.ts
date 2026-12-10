import type { ReactNode } from 'react';

/**
 * Surface bleed mode: `full` spans edge-to-edge (collections, tables), `inset` applies standard page padding (charts,
 * grids), and `reading` wraps content in a `ReadingColumn` for prose and forms.
 */
export type SurfaceBleed = 'full' | 'inset' | 'reading';

/** Semantic family identifier for a surface descriptor. */
export type SurfaceKind = 'collection' | 'chart' | 'form' | 'reading' | 'detail' | 'custom' | (string & {});

const SURFACE_DESCRIPTOR_BRAND: unique symbol = Symbol.for('mechane.surfaceDescriptor');

export type SurfaceDescriptorInput<Kind extends SurfaceKind = SurfaceKind> = {
  readonly kind: Kind;
  readonly bleed: SurfaceBleed;
  readonly node: ReactNode;
  readonly title?: string | undefined;
  readonly hideHeader?: boolean | undefined;
};

/**
 * Opaque surface descriptor carrying a rendered surface node with its layout bleed and optional header hints. Lives in
 * `foundations` so `collections`, `forms`, `charts`, and `layout` can produce and consume descriptors acyclically.
 */
export type SurfaceDescriptor<Kind extends SurfaceKind = SurfaceKind> = {
  readonly [SURFACE_DESCRIPTOR_BRAND]: true;
  readonly kind: Kind;
  readonly bleed: SurfaceBleed;
  readonly node: ReactNode;
  readonly title?: string | undefined;
  readonly hideHeader?: boolean | undefined;
};

/** Creates a branded, immutable `SurfaceDescriptor`. */
export function createSurfaceDescriptor<Kind extends SurfaceKind = SurfaceKind>(
  input: SurfaceDescriptorInput<Kind>,
): SurfaceDescriptor<Kind> {
  return Object.freeze({
    [SURFACE_DESCRIPTOR_BRAND]: true as const,
    kind: input.kind,
    bleed: input.bleed,
    node: input.node,
    ...(input.title !== undefined && { title: input.title }),
    ...(input.hideHeader !== undefined && { hideHeader: input.hideHeader }),
  });
}

/** Runtime type guard identifying values constructed via `createSurfaceDescriptor`. */
export function isSurfaceDescriptor(value: unknown): value is SurfaceDescriptor {
  return (
    typeof value === 'object' &&
    value !== null &&
    SURFACE_DESCRIPTOR_BRAND in value &&
    (value as Record<PropertyKey, unknown>)[SURFACE_DESCRIPTOR_BRAND] === true
  );
}
