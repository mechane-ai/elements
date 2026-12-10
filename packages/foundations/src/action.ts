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
  readonly description?: ReactNode;
  readonly confirmLabel?: string | undefined;
  readonly tone?: 'negative' | 'default' | undefined;
  readonly requireTypedMatch?: string | undefined;
};

/** Risk level of a mutation action. `destructive` requires an explicit `confirm` dialog at compile time. */
export type ActionConsequence = 'default' | 'destructive';

/** Discriminated consequence/confirmation contract shared by `MutateAction`, `MutationButton`, and `useMutationAction`. */
export type MutationConsequenceProps =
  | { readonly consequence?: 'default' | undefined; readonly confirm?: ActionConfirmation | undefined }
  | { readonly consequence: 'destructive'; readonly confirm: ActionConfirmation };

export type NavigationAction<Label extends string = string> = {
  readonly kind: 'navigation';
  readonly label: Label & NonRefreshLabel<Label>;
  readonly href: string;
  readonly onNavigate?: (() => SyncVoid) | undefined;
  readonly icon?: ReactNode;
  readonly trailingIcon?: ReactNode;
  readonly isExternal?: boolean | undefined;
  readonly appearance?: 'link' | 'button' | undefined;
};

export type CopyAction<Label extends string = string> = {
  readonly kind: 'copy';
  readonly label: Label & NonRefreshLabel<Label>;
  readonly value: string;
  readonly copiedLabel?: string | undefined;
  readonly icon?: ReactNode;
};

export type LocalAction<Label extends string = string> = {
  readonly kind: 'local';
  readonly label: Label & NonRefreshLabel<Label>;
  readonly onAction: () => SyncVoid;
  readonly icon?: ReactNode;
  readonly variant?: 'solid' | 'outline' | 'ghost' | undefined;
  readonly isDisabled?: boolean | undefined;
};

export type MutateAction<Label extends string = string> = {
  readonly kind: 'mutate';
  readonly id?: string | undefined;
  readonly label: Label & NonRefreshLabel<Label>;
  readonly onRun: () => Promise<void>;
  readonly icon?: ReactNode;
  readonly variant?: 'solid' | 'outline' | 'ghost' | undefined;
  readonly tone?: 'default' | 'negative' | undefined;
  readonly isDisabled?: boolean | undefined;
  readonly successToast?: string | undefined;
  readonly errorTitle?: string | undefined;
} & MutationConsequenceProps;

/** Unified typed action contract shared across buttons, page headers, menus, and toolbars. */
export type Action<Label extends string = string> =
  | NavigationAction<Label>
  | CopyAction<Label>
  | LocalAction<Label>
  | MutateAction<Label>;
