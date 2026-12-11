/**
 * `@mechane-ai/elements/extend` — Public authoring SDK for custom surfaces, table columns, detail items, and chart
 * frames that snap directly into `@mechane-ai/elements` page hosts without breaking closed-boundary guarantees.
 *
 * StyleX token note: do NOT expect `tokens.stylex` or `constants.stylex` to be re-exported from this module.
 * StyleX hashes variables and constants from their defining import path, so custom extension files MUST import
 * `@mechane-ai/elements/tokens.stylex` and `@mechane-ai/elements/constants.stylex` directly for CSS variable hashes
 * to match `@mechane-ai/elements` styles.
 */
import * as stylex from '@stylexjs/stylex';
import { createElement } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { FigureFrame } from '../../charts/src/figure/figure-frame.tsx';
import type { FigureFrameProps } from '../../charts/src/figure/figure-frame.tsx';
import type { DataTableColumnRole } from '../../collections/src/data-table-geometry.ts';
import { registerExtensionDetailItem } from '../../collections/src/detail-item-registry.ts';
import type { DetailItem, ExtensionDetailItemSpec } from '../../collections/src/detail-item-registry.ts';
import { registerExtensionTableColumn } from '../../collections/src/table-column-registry.ts';
import type {
  DataTableColumn,
  ExtensionTableColumnSpec,
  TableSortValue,
} from '../../collections/src/table-column-registry.ts';
import { SectionHeading } from '../../core/src/section-heading.tsx';
import type { SectionHeadingProps } from '../../core/src/section-heading.tsx';
import { accessibility } from '../../foundations/src/accessibility.ts';
import { createSurface } from '../../foundations/src/surface-descriptor.ts';
import type {
  DocumentSurfaceKind,
  Surface,
  SurfaceBleed,
  SurfaceHostContext,
} from '../../foundations/src/surface-descriptor.ts';
import {
  ChartHeaderOwnerContext,
  TabSoleSurfaceContext,
  useChartHeaderOwner,
} from '../../foundations/src/tab-sole-surface-context.tsx';
import type { ChartHeaderOwner } from '../../foundations/src/tab-sole-surface-context.tsx';
import { colors, controls } from '../../foundations/src/tokens.stylex.ts';

export { SectionHeading, useChartHeaderOwner };
export type {
  ChartHeaderOwner,
  DataTableColumn,
  DataTableColumnRole,
  DetailItem,
  DocumentSurfaceKind,
  ExtensionDetailItemSpec,
  ExtensionTableColumnSpec,
  SectionHeadingProps,
  Surface,
  SurfaceHostContext,
  TableSortValue,
};

/** Props supplied to a custom extension surface component rendered by `PageHost`. */
export type ExtensionSurfaceProps<Data, Config = undefined> = Config extends undefined
  ? { readonly data: Data; readonly host: SurfaceHostContext }
  : { readonly data: Data; readonly host: SurfaceHostContext; readonly config: Config };

/** Props supplied to a custom extension surface's cold-start placeholder component. */
export type ExtensionSurfacePlaceholderProps<Config = undefined> = Config extends undefined
  ? { readonly host: SurfaceHostContext }
  : { readonly host: SurfaceHostContext; readonly config: Config };

/**
 * Definition accepted by `defineSurface`. Bleed is always derived from `kind`; callers cannot pass an explicit
 * `bleed` override. Pass a module-level `render` / `placeholder` component paired with `config` so recreating a
 * surface descriptor on rerenders updates props in place without unmounting the rendered subtree.
 */
export type ExtensionSurfaceDefinition<
  Kind extends DocumentSurfaceKind,
  Data = unknown,
  Config = undefined,
> = Config extends undefined
  ? {
      readonly kind: Kind;
      readonly title?: string | undefined;
      readonly bleed?: never;
      readonly config?: undefined;
      readonly render: ComponentType<ExtensionSurfaceProps<Data>>;
      readonly placeholder: ComponentType<ExtensionSurfacePlaceholderProps>;
    }
  : {
      readonly kind: Kind;
      readonly title?: string | undefined;
      readonly bleed?: never;
      readonly config: Config;
      readonly render: ComponentType<ExtensionSurfaceProps<Data, Config>>;
      readonly placeholder: ComponentType<ExtensionSurfacePlaceholderProps<Config>>;
    };

const SURFACE_BLEED_BY_KIND: Readonly<Record<DocumentSurfaceKind, SurfaceBleed>> = {
  collection: 'full',
  calendar: 'full',
  viewport: 'full',
  sections: 'full',
  chart: 'inset',
  detail: 'inset',
  metrics: 'inset',
  progress: 'inset',
  content: 'inset',
  form: 'reading',
  reading: 'reading',
};

/**
 * Registers a custom React surface component as an opaque `Surface<Kind, Data>` descriptor for `WorkspacePage` and
 * `RecordPage`. Automatically derives `bleed` from `kind` and mounts `render` / `placeholder` as real React elements
 * so hooks inside extension components keep isolated lifecycles across cold-start transitions.
 */
function isReactComponentType(value: unknown): boolean {
  if (typeof value === 'function') {
    return true;
  }

  if (typeof value === 'object' && value !== null && '$$typeof' in value) {
    const marker = (value as { readonly $$typeof?: unknown }).$$typeof;

    return (
      typeof marker === 'symbol' &&
      marker !== Symbol.for('react.transitional.element') &&
      marker !== Symbol.for('react.element')
    );
  }

  return false;
}

export function defineSurface<Kind extends DocumentSurfaceKind, Data = unknown, Config = undefined>(
  definition: ExtensionSurfaceDefinition<Kind, Data, Config>,
): Surface<Kind, Data> {
  if (typeof definition !== 'object' || definition === null) {
    throw new TypeError('defineSurface requires a surface definition object.');
  }

  if ('bleed' in definition && definition.bleed !== undefined) {
    throw new TypeError('defineSurface derives `bleed` automatically from `kind`; do not pass an explicit `bleed`.');
  }

  if (typeof definition.kind !== 'string' || !Object.hasOwn(SURFACE_BLEED_BY_KIND, definition.kind)) {
    throw new TypeError(
      'defineSurface `kind` must be a valid DocumentSurfaceKind ("collection", "calendar", "viewport", "sections", "chart", "detail", "metrics", "progress", "content", "form", or "reading").',
    );
  }

  if (!isReactComponentType(definition.render)) {
    throw new TypeError('defineSurface requires a React component in `render`.');
  }

  if (!isReactComponentType(definition.placeholder)) {
    throw new TypeError('defineSurface requires a React component in `placeholder`.');
  }

  const Component = definition.render as ComponentType<Record<string, unknown>>;
  const Placeholder = definition.placeholder as ComponentType<Record<string, unknown>>;
  const hasConfig = 'config' in definition && definition.config !== undefined;
  const config = definition.config;
  const bleed = SURFACE_BLEED_BY_KIND[definition.kind];

  return createSurface<Kind, Data>({
    kind: definition.kind,
    bleed,
    ...(definition.title !== undefined && { title: definition.title }),
    render: (data, host) => createElement(Component, hasConfig ? { data, host, config } : { data, host }),
    renderPlaceholder: (host) => createElement(Placeholder, hasConfig ? { host, config } : { host }),
  });
}

/**
 * Validates and registers a custom `DataTableColumn<Row>` so extension cells integrate cleanly into `DataTable` and
 * `CollectionPage` without needing `tableColumns.unsafeCell`.
 */
export function defineTableColumn<Row>(definition: ExtensionTableColumnSpec<Row>): DataTableColumn<Row> {
  return registerExtensionTableColumn(definition);
}

/**
 * Validates and registers a custom `DetailItem` with an explicit accessible `reading` string so rich `ReactNode`
 * values expose clean `@ui-sdk` field readings inside `<Details />`.
 */
export function defineDetailItem(definition: ExtensionDetailItemSpec): DetailItem {
  return registerExtensionDetailItem(definition);
}

/** Props for `ExtensionChartFrame` (same framing contract as `FigureFrame` without internal `figure` overrides). */
export type ExtensionChartFrameProps = Omit<FigureFrameProps, 'figure'>;

const SELF_HEADER_OWNER: ChartHeaderOwner = Object.freeze({ kind: 'self' });

/**
 * Wraps `FigureFrame` for custom extension charts and resets `ChartHeaderOwnerContext` to `{ kind: 'self' }` around
 * its children so nested charts inside custom views cannot accidentally inherit a host's title suppression.
 */
export function ExtensionChartFrame({ children, ...props }: ExtensionChartFrameProps): ReactNode {
  const isolatedChildren = createElement(
    ChartHeaderOwnerContext.Provider,
    { value: SELF_HEADER_OWNER },
    createElement(TabSoleSurfaceContext.Provider, { value: false }, children),
  );

  return createElement(FigureFrame, { ...props, children: isolatedChildren });
}

const focusStyles = stylex.create({
  focusRing: {
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: 2,
    },
  },
  insetFocusRing: {
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: `calc(0px - ${controls.focusWidth})`,
    },
  },
});

/**
 * Compiled StyleX helper objects reusing `@mechane-ai/elements` focus and accessibility tokens.
 * Import `@mechane-ai/elements/tokens.stylex` and `@mechane-ai/elements/constants.stylex` directly in your own files
 * for design tokens.
 */
export const extensionStyles = Object.freeze({
  focusRing: focusStyles.focusRing,
  insetFocusRing: focusStyles.insetFocusRing,
  srOnly: accessibility.hidden,
});
