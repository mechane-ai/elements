/**
 * Lightweight JSDOM / DOM-mock interaction verifiers for mechane elements apps:
 *
 * - `verifyMutationLock(triggerButton, deferred)` verifies double-click lock & disabled/aria-disabled pending state
 * - `verifyDraftRetention(inputElement, triggerRefresh)` verifies draft value and focus survive background refreshes
 */

export type MutationTriggerLike = {
  readonly click: () => void;
  readonly getAttribute: (name: string) => string | null;
  readonly disabled?: boolean | undefined;
};

export type DeferredMutationLike = {
  /** Resolves the in-flight mutation promise. */
  readonly resolve: () => void;
  /** Optional getter returning the current number of mutation callback invocations. */
  readonly getInvocationCount?: (() => number) | undefined;
  /** Optional readable invocation counter (alternative to `getInvocationCount`). */
  readonly invocationCount?: number | undefined;
  /** Optional promise settled by `resolve()` to await before finalizing. */
  readonly promise?: Promise<unknown> | undefined;
  /** Optional flush callback (e.g. `() => Promise.resolve()` or Testing Library `act`) run after state updates. */
  readonly flush?: (() => void | Promise<void>) | undefined;
};

export type VerifyMutationLockResult = {
  readonly isPassed: true;
  readonly invocations: number | undefined;
  readonly wasDisabledWhilePending: true;
};

export type DraftInputLike = {
  value: string;
  readonly focus?: (() => void) | undefined;
  readonly dispatchEvent?: ((event: Event) => boolean) | undefined;
  readonly ownerDocument?: { readonly activeElement?: unknown } | null | undefined;
  readonly isFocused?: (() => boolean) | undefined;
  readonly onInput?: ((value: string) => void) | undefined;
};

export type VerifyDraftRetentionOptions = {
  /** Draft string typed into the input prior to refresh (default: `'unsaved-draft-value'`). */
  readonly draftValue?: string | undefined;
  /** Optional custom typing helper (e.g. Testing Library `userEvent.type`). */
  readonly setValue?: ((element: DraftInputLike, value: string) => void | Promise<void>) | undefined;
  /** Optional flush callback invoked after `triggerRefresh`. */
  readonly flush?: (() => void | Promise<void>) | undefined;
};

export type VerifyDraftRetentionResult = {
  readonly isPassed: true;
  readonly draftValue: string;
  readonly retainedValue: string;
  readonly retainedFocus: true;
};

const DEFAULT_DRAFT_VALUE = 'unsaved-draft-value';

function isDisabledOrAriaDisabled(element: MutationTriggerLike): boolean {
  return (
    element.disabled === true ||
    element.getAttribute('disabled') !== null ||
    element.getAttribute('aria-disabled') === 'true'
  );
}

function readInvocationCount(deferred: DeferredMutationLike): number | undefined {
  if (deferred.getInvocationCount !== undefined) {
    return deferred.getInvocationCount();
  }

  return deferred.invocationCount;
}

function hasFocus(element: DraftInputLike): boolean {
  if (typeof element.isFocused === 'function') {
    return element.isFocused();
  }

  const doc = element.ownerDocument ?? globalThis.document;

  if (doc !== undefined && doc !== null && 'activeElement' in doc) {
    return doc.activeElement === element;
  }

  return false;
}

function dispatchInputEvents(element: DraftInputLike, value: string): void {
  element.value = value;

  if (typeof element.dispatchEvent === 'function') {
    if (typeof Event === 'function') {
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      element.dispatchEvent({ type: 'input', bubbles: true } as Event);
      element.dispatchEvent({ type: 'change', bubbles: true } as Event);
    }

    return;
  }

  element.onInput?.(value);
}

/**
 * Clicks `triggerButton` twice rapidly while `deferred` is pending, asserting that:
 *
 * 1. The button is marked `disabled` or `aria-disabled="true"` while the mutation is in flight.
 * 2. When invocation tracking is provided on `deferred`, the mutation callback ran exactly once (not 0 and not 2+).
 */
export async function verifyMutationLock(
  triggerButton: MutationTriggerLike,
  deferred: DeferredMutationLike,
): Promise<VerifyMutationLockResult> {
  const beforeCount = readInvocationCount(deferred);

  triggerButton.click();
  await deferred.flush?.();
  await Promise.resolve();

  const lockedAfterFirstClick = isDisabledOrAriaDisabled(triggerButton);

  triggerButton.click();
  await deferred.flush?.();
  await Promise.resolve();

  const lockedAfterSecondClick = isDisabledOrAriaDisabled(triggerButton);
  const wasDisabledWhilePending = lockedAfterFirstClick && lockedAfterSecondClick;

  const afterSecondClickCount = readInvocationCount(deferred);

  deferred.resolve();

  if (deferred.promise !== undefined) {
    await Promise.allSettled([deferred.promise]);
  }

  await deferred.flush?.();
  await Promise.resolve();

  const afterResolveCount = readInvocationCount(deferred);
  const finalCount = afterResolveCount ?? afterSecondClickCount;
  const invocations = beforeCount !== undefined && finalCount !== undefined ? finalCount - beforeCount : finalCount;

  const failures: string[] = [];

  if (!wasDisabledWhilePending) {
    failures.push(
      'Trigger button was not disabled or aria-disabled="true" while the mutation promise was pending. Use <MutationButton> or PageAction { kind: "mutate" } so triggers lock automatically while in flight.',
    );
  }

  if (invocations !== undefined && invocations !== 1) {
    failures.push(
      `Expected mutation callback to run exactly once across rapid double-click, but it ran ${invocations} time(s). Guard in-flight mutations with <MutationButton> or PageAction { kind: "mutate" }.`,
    );
  }

  if (failures.length > 0) {
    throw new Error(`verifyMutationLock failed:\n- ${failures.join('\n- ')}`);
  }

  return { isPassed: true, invocations, wasDisabledWhilePending: true };
}

/**
 * Focuses `inputElement`, types a draft value, invokes `triggerRefresh`, and asserts that both the input's draft value
 * and focus were retained across the refresh/re-render.
 */
export async function verifyDraftRetention(
  inputElement: DraftInputLike,
  triggerRefresh: () => void | Promise<void>,
  options?: VerifyDraftRetentionOptions,
): Promise<VerifyDraftRetentionResult> {
  const draftValue = options?.draftValue ?? DEFAULT_DRAFT_VALUE;

  inputElement.focus?.();

  if (options?.setValue !== undefined) {
    await options.setValue(inputElement, draftValue);
  } else {
    dispatchInputEvents(inputElement, draftValue);
  }

  await triggerRefresh();
  await options?.flush?.();
  await Promise.resolve();

  const retainedValue = inputElement.value;
  const retainedFocus = hasFocus(inputElement);
  const failures: string[] = [];

  if (retainedValue !== draftValue) {
    failures.push(
      `Input lost its draft value across refresh (expected "${draftValue}", got "${retainedValue}"). Keep local form drafts mounted and isolated from background query refreshes.`,
    );
  }

  if (!retainedFocus) {
    failures.push(
      'Input lost focus across refresh. Preserve element identity and avoid remounting inputs during background refreshes.',
    );
  }

  if (failures.length > 0) {
    throw new Error(`verifyDraftRetention failed:\n- ${failures.join('\n- ')}`);
  }

  return { isPassed: true, draftValue, retainedValue, retainedFocus: true };
}
