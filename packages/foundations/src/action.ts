import type { ReactNode } from 'react';
import type { NonRefreshLabel } from './labels.ts';

/**
 * Return type for synchronous local handlers. Disables TypeScript's `() => Promise<T>` assignability to `() => void`
 * so asynchronous writes must use the `mutate` action path with pending state, double-submit locking, and error
 * reporting.
 */
export type SyncVoid = void | { readonly __syncOnly: never };

/** Confirmation dialog configuration for consequential or destructive mutations. */
export type ActionConfirmation = {
  readonly title: string;
  readonly description?: string | undefined;
  readonly confirmLabel?: string | undefined;
  readonly tone?: 'negative' | 'default' | undefined;
  readonly requireTypedMatch?: string | undefined;
};

/** Semantic visual emphasis for toolbar and view actions. */
export type ActionEmphasis = 'quiet' | 'outline' | 'primary';

/** Risk level of a mutation action. `destructive` requires an explicit `confirm` dialog at compile time. */
export type ActionConsequence = 'default' | 'destructive';

/** Discriminated consequence/confirmation contract shared by `MutateAction`, `MutationButton`, and `useMutationAction`. */
export type MutationConsequenceProps =
  | { readonly consequence?: 'default' | undefined; readonly confirm?: ActionConfirmation | undefined }
  | { readonly consequence: 'destructive'; readonly confirm: ActionConfirmation };

/**
 * Navigation action for page toolbars and menus. Always renders as an accessible `<a href>` styled with standard
 * toolbar button chrome (never a raw blue underlined link); external destinations automatically render the external
 * arrow glyph.
 */
export type NavigationAction<Label extends string = string> = {
  readonly kind: 'navigation';
  readonly label: Label & NonRefreshLabel<Label>;
  readonly href: string;
  readonly onNavigate?: (() => SyncVoid) | undefined;
  readonly icon?: ReactNode;
  readonly isExternal?: boolean | undefined;
  readonly emphasis?: ActionEmphasis | undefined;
  readonly appearance?: never;
  readonly trailingIcon?: never;
};

export type CopyAction<Label extends string = string> = {
  readonly kind: 'copy';
  readonly label: Label & NonRefreshLabel<Label>;
  readonly value: string;
  readonly copiedLabel?: string | undefined;
  readonly icon?: ReactNode;
  readonly emphasis?: ActionEmphasis | undefined;
};

export type LocalAction<Label extends string = string> = {
  readonly kind: 'local';
  readonly label: Label & NonRefreshLabel<Label>;
  readonly onAction: () => SyncVoid;
  readonly icon?: ReactNode;
  readonly isPrimary?: boolean | undefined;
  readonly emphasis?: ActionEmphasis | undefined;
  readonly presentation?: 'label' | 'icon' | undefined;
  readonly isPressed?: boolean | undefined;
  readonly hasIndicator?: boolean | undefined;
  readonly isDisabled?: boolean | undefined;
  readonly variant?: never;
  readonly tone?: never;
};

export type MutateAction<Label extends string = string> = {
  readonly kind: 'mutate';
  readonly id?: string | undefined;
  readonly label: Label & NonRefreshLabel<Label>;
  readonly onRun: () => Promise<void>;
  readonly icon?: ReactNode;
  readonly isPrimary?: boolean | undefined;
  readonly emphasis?: ActionEmphasis | undefined;
  readonly isDisabled?: boolean | undefined;
  readonly successToast?: string | undefined;
  readonly errorTitle?: string | undefined;
  readonly variant?: never;
  readonly tone?: never;
} & MutationConsequenceProps;

/** Unified typed action contract shared across buttons, page headers, menus, and toolbars. */
export type Action<Label extends string = string> =
  | NavigationAction<Label>
  | CopyAction<Label>
  | LocalAction<Label>
  | MutateAction<Label>;

/**
 * Shared item-level activation contract for table rows, matrix cells/axes, and chart datums.
 * Navigation `href` may return `null` when a specific row or cell is not yet actionable (for example an in-progress
 * job); unavailable items render plain content with no link, click handler, or hover chrome.
 */
export type ItemAction<Item> =
  | {
      readonly kind: 'navigation';
      readonly href: (item: Item) => string | null;
      readonly label?: ((item: Item) => string) | undefined;
      readonly onNavigate?: ((item: Item, href: string) => SyncVoid) | undefined;
      readonly onAction?: never;
      readonly isDisabled?: never;
    }
  | {
      readonly kind: 'local';
      readonly label: (item: Item) => string;
      readonly onAction: (item: Item) => SyncVoid;
      readonly isDisabled?: ((item: Item) => boolean) | undefined;
      readonly href?: never;
      readonly onNavigate?: never;
    };
