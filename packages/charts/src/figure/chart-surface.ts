import type { ReactNode } from 'react';
import { createSurfaceDescriptor } from '../../../foundations/src/surface-descriptor.ts';
import type { SurfaceDescriptor } from '../../../foundations/src/surface-descriptor.ts';

export type ChartSurfaceOptions = { readonly title?: string | undefined; readonly hideHeader?: boolean | undefined };

/**
 * Wraps a chart or `ChartGrid` node in a branded `SurfaceDescriptor<'chart'>` with `bleed: 'inset'`, so `WorkspacePage`
 * and `RecordPage.View` apply inset padding automatically without manual `bleed` selection.
 */
export function chartSurface(node: ReactNode, options?: ChartSurfaceOptions): SurfaceDescriptor<'chart'> {
  return createSurfaceDescriptor({
    kind: 'chart',
    bleed: 'inset',
    node,
    ...(options?.title !== undefined && { title: options.title }),
    ...(options?.hideHeader !== undefined && { hideHeader: options.hideHeader }),
  });
}
