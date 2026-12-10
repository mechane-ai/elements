import type { ReactNode } from 'react';
import type { ActionConfirmation } from '../../foundations/src/action.ts';
import type { NonRefreshLabel } from '../../foundations/src/labels.ts';

/** Scope of a collection's active row selection: current page only (default) or every row matching the query. */
export type SelectionScope = 'page' | 'all-matching';

/**
 * Immutable selection snapshot captured at the instant a bulk action starts or its confirmation dialog opens. Live row
 * updates cannot mutate `ids`, `scope`, or `count` while the user confirms or while the action runs.
 */
export type SelectionSnapshot = {
  readonly ids: ReadonlyArray<string>;
  readonly scope: SelectionScope;
  readonly count: number;
};

export type BulkActionConfirmation = ActionConfirmation | ((snapshot: SelectionSnapshot) => ActionConfirmation);

export type BulkActionConsequenceProps =
  | { readonly consequence?: 'default' | undefined; readonly confirm?: BulkActionConfirmation | undefined }
  | { readonly consequence: 'destructive'; readonly confirm: BulkActionConfirmation };

export type CollectionBulkAction<Label extends string = string> = {
  readonly id: string;
  readonly label: Label & NonRefreshLabel<Label>;
  readonly onRun: (snapshot: SelectionSnapshot) => Promise<void>;
  readonly icon?: ReactNode;
  readonly variant?: 'solid' | 'outline' | 'ghost' | undefined;
  readonly tone?: 'default' | 'negative' | undefined;
  readonly isDisabled?: boolean | undefined;
  readonly successToast?: string | undefined;
  readonly errorTitle?: string | undefined;
  /** Automatically clears the selection when `onRun` resolves (default: `true`). */
  readonly clearOnSuccess?: boolean | undefined;
} & BulkActionConsequenceProps;

export type StagedBulkAction = {
  readonly snapshot: SelectionSnapshot;
  readonly confirmation: ActionConfirmation | undefined;
  readonly execute: () => Promise<void>;
};

/** Captures a frozen, immutable `SelectionSnapshot` detached from live selection state. */
export function createSelectionSnapshot(params: {
  readonly selectedIds: ReadonlySet<string> | ReadonlyArray<string>;
  readonly scope?: SelectionScope | undefined;
  readonly totalMatchingCount?: number | undefined;
}): SelectionSnapshot {
  const scope: SelectionScope = params.scope ?? 'page';
  const ids = Object.freeze(Array.from(params.selectedIds));
  const count =
    scope === 'all-matching' && params.totalMatchingCount !== undefined ? params.totalMatchingCount : ids.length;

  return Object.freeze({ ids, scope, count });
}

/** Resolves a static or snapshot-parameterized `ActionConfirmation` for a bulk action. */
export function resolveBulkActionConfirmation(
  action: CollectionBulkAction,
  snapshot: SelectionSnapshot,
): ActionConfirmation | undefined {
  if (action.confirm === undefined) {
    return undefined;
  }

  return typeof action.confirm === 'function' ? action.confirm(snapshot) : action.confirm;
}

/**
 * Stages a bulk action by capturing an immutable `SelectionSnapshot` immediately, resolving its confirmation copy
 * against that frozen snapshot, and binding `execute()` to run exclusively on that captured snapshot.
 */
export function stageBulkAction(params: {
  readonly action: CollectionBulkAction;
  readonly selectedIds: ReadonlySet<string> | ReadonlyArray<string>;
  readonly scope?: SelectionScope | undefined;
  readonly totalMatchingCount?: number | undefined;
}): StagedBulkAction {
  const snapshot = createSelectionSnapshot({
    selectedIds: params.selectedIds,
    scope: params.scope,
    totalMatchingCount: params.totalMatchingCount,
  });
  const confirmation = resolveBulkActionConfirmation(params.action, snapshot);

  return { snapshot, confirmation, execute: () => params.action.onRun(snapshot) };
}
