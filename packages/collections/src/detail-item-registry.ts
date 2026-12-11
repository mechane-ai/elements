import type { ReactNode } from 'react';

declare const DETAIL_ITEM_BRAND: unique symbol;

/**
 * Opaque branded detail item produced exclusively by `detailItems.*` or `defineDetailItem`.
 * Exposes no public `value` property; rendered content lives in a module-private `WeakMap` so spread clones
 * (`{ ...detailItems.text(...), value: ... }`) and hand-built objects are rejected at compile time and runtime.
 */
export type DetailItem = { readonly [DETAIL_ITEM_BRAND]: true; readonly label: string };

/** Full internal detail item record stored in the module-private `WeakMap`. */
export type InternalDetailItem = {
  readonly label: string;
  readonly value: ReactNode;
  readonly reading?: string | undefined;
};

/** Input specification for a custom extension `DetailItem` with an explicit accessible reading. */
export type ExtensionDetailItemSpec = { readonly label: string; readonly value: ReactNode; readonly reading: string };

const DETAIL_ITEM_REGISTRY = new WeakMap<object, InternalDetailItem>();

const DETAIL_ITEM_PROVENANCE_ERROR =
  'Detail items must be created with detailItems.* factories, not cloned or hand-built.';

/** Internal factory for `detailItems.*` builders. Not exported publicly. */
export function createInternalDetailItem(label: string, value: ReactNode, reading?: string): DetailItem {
  const handle = Object.freeze({ label }) as DetailItem;
  const record: InternalDetailItem =
    reading === undefined ? Object.freeze({ label, value }) : Object.freeze({ label, value, reading });

  DETAIL_ITEM_REGISTRY.set(handle, record);

  return handle;
}

/**
 * Validates and registers a custom extension detail item in the private registry so rich `ReactNode` values
 * preserve accessible `@ui-sdk` field readings inside `<Details />`.
 */
export function registerExtensionDetailItem(definition: ExtensionDetailItemSpec): DetailItem {
  if (typeof definition !== 'object' || definition === null) {
    throw new TypeError('defineDetailItem requires a definition object.');
  }

  if (typeof definition.label !== 'string' || definition.label.trim().length === 0) {
    throw new TypeError('defineDetailItem requires a non-empty `label` string.');
  }

  if (typeof definition.reading !== 'string' || definition.reading.trim().length === 0) {
    throw new TypeError('defineDetailItem requires a non-empty `reading` string for accessible field output.');
  }

  return createInternalDetailItem(definition.label.trim(), definition.value, definition.reading.trim());
}

/** Resolves the private label/value record for a factory-issued `DetailItem`. Throws on clones or hand-built objects. */
export function resolveDetailItem(item: DetailItem): InternalDetailItem {
  if (typeof item !== 'object' || item === null) {
    throw new Error(DETAIL_ITEM_PROVENANCE_ERROR);
  }

  const record = DETAIL_ITEM_REGISTRY.get(item);

  if (record === undefined) {
    throw new Error(DETAIL_ITEM_PROVENANCE_ERROR);
  }

  return record;
}
