import type { ComponentType, ReactNode } from 'react';
import type { SurfaceDescriptor } from '../../foundations/src/surface-descriptor.ts';
import { CollectionSection } from './collection-page.tsx';
import type { CollectionSectionProps } from './collection-page.tsx';
import { Details } from './inspector.tsx';
import type { DetailsProps } from './inspector.tsx';
import { Metric, MetricGrid } from './metrics.tsx';
import type { MetricGridProps, MetricProps } from './metrics.tsx';
import type { CollectionQueryFilters } from './query-codec.ts';
import { createCollectionSurfaceFactories } from './surfaces-model.ts';
import type { SurfaceDescriptorOptions } from './surfaces-model.ts';

export type { SurfaceDescriptorOptions };

export type DetailsSurfaceProps = DetailsProps & SurfaceDescriptorOptions;

export type MetricsSurfaceProps = MetricGridProps &
  SurfaceDescriptorOptions & { readonly items?: ReadonlyArray<MetricProps> | undefined };

const factories = createCollectionSurfaceFactories({
  CollectionSection: CollectionSection as unknown as ComponentType<
    CollectionSectionProps<object, string, CollectionQueryFilters> & { readonly hideHeader?: boolean | undefined }
  >,
  Details: Details as unknown as ComponentType<DetailsSurfaceProps>,
  MetricGrid: MetricGrid as unknown as ComponentType<Omit<MetricsSurfaceProps, 'items' | 'title' | 'hideHeader'>>,
  Metric,
});

/** Creates a full-bleed `SurfaceDescriptor<'collection'>` for `WorkspacePage` and tabbed hosts. */
export function collectionSurface<
  Row extends object,
  Title extends string = string,
  Filters extends CollectionQueryFilters = CollectionQueryFilters,
>(
  props: CollectionSectionProps<Row, Title, Filters> & { readonly hideHeader?: boolean | undefined },
): SurfaceDescriptor<'collection'>;
export function collectionSurface(node: ReactNode, options?: SurfaceDescriptorOptions): SurfaceDescriptor<'collection'>;
export function collectionSurface(input: unknown, options?: SurfaceDescriptorOptions): SurfaceDescriptor<'collection'> {
  return factories.collectionSurface(
    input as
      | (CollectionSectionProps<object, string, CollectionQueryFilters> & { readonly hideHeader?: boolean | undefined })
      | ReactNode,
    options,
  );
}

/** Creates an inset `SurfaceDescriptor<'detail'>` for `<Details />` views. */
export function detailsSurface(props: DetailsSurfaceProps): SurfaceDescriptor<'detail'>;
export function detailsSurface(node: ReactNode, options?: SurfaceDescriptorOptions): SurfaceDescriptor<'detail'>;
export function detailsSurface(
  input: DetailsSurfaceProps | ReactNode,
  options?: SurfaceDescriptorOptions,
): SurfaceDescriptor<'detail'> {
  return factories.detailsSurface(input, options);
}

/** Creates an inset `SurfaceDescriptor<'metrics'>` for `<MetricGrid />` summary strips and metric panels. */
export function metricsSurface(props: MetricsSurfaceProps): SurfaceDescriptor<'metrics'>;
export function metricsSurface(node: ReactNode, options?: SurfaceDescriptorOptions): SurfaceDescriptor<'metrics'>;
export function metricsSurface(
  input: MetricsSurfaceProps | ReactNode,
  options?: SurfaceDescriptorOptions,
): SurfaceDescriptor<'metrics'> {
  return factories.metricsSurface(input, options);
}
