import { createElement, isValidElement } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { createSurfaceDescriptor } from '../../foundations/src/surface-descriptor.ts';
import type { SurfaceDescriptor } from '../../foundations/src/surface-descriptor.ts';

export type SurfaceDescriptorOptions = {
  readonly title?: string | undefined;
  readonly hideHeader?: boolean | undefined;
};

export type CollectionSurfaceInputProps = {
  readonly read: unknown;
  readonly columns: ReadonlyArray<unknown>;
  readonly query: unknown;
  readonly title?: string | undefined;
  readonly showHeader?: boolean | undefined;
  readonly hideHeader?: boolean | undefined;
};

export type DetailsSurfaceInputProps = {
  readonly items: ReadonlyArray<unknown>;
  readonly title?: string | undefined;
  readonly hideHeader?: boolean | undefined;
};

export type MetricSurfaceItemProps = { readonly label: string };

export type MetricsSurfaceInputProps<Item extends MetricSurfaceItemProps = MetricSurfaceItemProps> = {
  readonly layout?: 'inline' | 'columns' | undefined;
  readonly items?: ReadonlyArray<Item> | undefined;
  readonly children?: ReactNode;
  readonly title?: string | undefined;
  readonly hideHeader?: boolean | undefined;
};

function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null || isValidElement(value) || Array.isArray(value)) {
    return false;
  }

  return !(Symbol.iterator in value);
}

function isCollectionProps(value: unknown): value is CollectionSurfaceInputProps {
  return isPlainRecord(value) && 'read' in value && 'columns' in value && 'query' in value;
}

function isDetailsProps(value: unknown): value is DetailsSurfaceInputProps {
  return isPlainRecord(value) && 'items' in value && Array.isArray(value['items']);
}

function isMetricsProps<Item extends MetricSurfaceItemProps>(value: unknown): value is MetricsSurfaceInputProps<Item> {
  return isPlainRecord(value);
}

/**
 * Pure factory building `collectionSurface`, `detailsSurface`, and `metricsSurface` over `createSurfaceDescriptor`.
 */
export function createCollectionSurfaceFactories<
  CollectionProps extends CollectionSurfaceInputProps,
  DetailsProps extends DetailsSurfaceInputProps,
  MetricsProps extends MetricsSurfaceInputProps<MetricItem>,
  MetricItem extends MetricSurfaceItemProps,
>(components: {
  readonly CollectionSection: ComponentType<CollectionProps>;
  readonly Details: ComponentType<DetailsProps>;
  readonly MetricGrid: ComponentType<Omit<MetricsProps, 'items' | 'title' | 'hideHeader'>>;
  readonly Metric: ComponentType<MetricItem>;
}) {
  function collectionSurface(
    input: CollectionProps | ReactNode,
    options?: SurfaceDescriptorOptions,
  ): SurfaceDescriptor<'collection'> {
    if (isCollectionProps(input)) {
      const { hideHeader, ...sectionProps } = input;
      const resolvedTitle = options?.title ?? sectionProps.title;
      const resolvedHideHeader =
        options?.hideHeader ?? hideHeader ?? (sectionProps.showHeader === false ? true : undefined);

      return createSurfaceDescriptor({
        kind: 'collection',
        bleed: 'full',
        node: createElement(components.CollectionSection, sectionProps as unknown as CollectionProps),
        ...(resolvedTitle !== undefined && { title: resolvedTitle }),
        ...(resolvedHideHeader !== undefined && { hideHeader: resolvedHideHeader }),
      });
    }

    return createSurfaceDescriptor({
      kind: 'collection',
      bleed: 'full',
      node: input,
      ...(options?.title !== undefined && { title: options.title }),
      ...(options?.hideHeader !== undefined && { hideHeader: options.hideHeader }),
    });
  }

  function detailsSurface(
    input: DetailsProps | ReactNode,
    options?: SurfaceDescriptorOptions,
  ): SurfaceDescriptor<'detail'> {
    if (isDetailsProps(input)) {
      const { title, hideHeader, ...detailsProps } = input;
      const resolvedTitle = options?.title ?? title;
      const resolvedHideHeader = options?.hideHeader ?? hideHeader;

      return createSurfaceDescriptor({
        kind: 'detail',
        bleed: 'inset',
        node: createElement(components.Details, detailsProps as unknown as DetailsProps),
        ...(resolvedTitle !== undefined && { title: resolvedTitle }),
        ...(resolvedHideHeader !== undefined && { hideHeader: resolvedHideHeader }),
      });
    }

    return createSurfaceDescriptor({
      kind: 'detail',
      bleed: 'inset',
      node: input,
      ...(options?.title !== undefined && { title: options.title }),
      ...(options?.hideHeader !== undefined && { hideHeader: options.hideHeader }),
    });
  }

  function metricsSurface(
    input: MetricsProps | ReactNode,
    options?: SurfaceDescriptorOptions,
  ): SurfaceDescriptor<'metrics'> {
    if (isMetricsProps<MetricItem>(input)) {
      const { title, hideHeader, items, children, ...gridProps } = input;
      const resolvedTitle = options?.title ?? title;
      const resolvedHideHeader = options?.hideHeader ?? hideHeader;
      const renderedChildren =
        items !== undefined
          ? items.map((item) => createElement(components.Metric, { ...item, key: item.label }))
          : children;

      return createSurfaceDescriptor({
        kind: 'metrics',
        bleed: 'inset',
        node: createElement(
          components.MetricGrid,
          gridProps as unknown as Omit<MetricsProps, 'items' | 'title' | 'hideHeader'>,
          renderedChildren,
        ),
        ...(resolvedTitle !== undefined && { title: resolvedTitle }),
        ...(resolvedHideHeader !== undefined && { hideHeader: resolvedHideHeader }),
      });
    }

    return createSurfaceDescriptor({
      kind: 'metrics',
      bleed: 'inset',
      node: input,
      ...(options?.title !== undefined && { title: options.title }),
      ...(options?.hideHeader !== undefined && { hideHeader: options.hideHeader }),
    });
  }

  return { collectionSurface, detailsSurface, metricsSurface };
}
