import type { ActionConfirmation } from '../../foundations/src/action.ts';

export type FormValues = Record<string, unknown>;

export type FormFieldErrors<Values extends FormValues> = Partial<Record<keyof Values, string>>;

export type FormSubmitResult<Values extends FormValues> =
  | { readonly status: 'ok'; readonly message?: string | undefined }
  | {
      readonly status: 'field-errors';
      readonly fieldErrors: FormFieldErrors<Values>;
      readonly message?: string | undefined;
    }
  | { readonly status: 'error'; readonly message: string };

export type FormStatusBanner = { readonly status: 'pending' | 'error' | 'success'; readonly message: string };

export type FormDraftState<Values extends FormValues> = {
  readonly recordKey: string | undefined;
  readonly baseline: Values;
  readonly values: Values;
  readonly dirtyFields: ReadonlySet<keyof Values>;
  readonly fieldErrors: FormFieldErrors<Values>;
  readonly formStatus: FormStatusBanner | null;
};

export type FormSubmitOutcome<Values extends FormValues> =
  | { readonly kind: 'locked' }
  | {
      readonly kind: 'validation-error';
      readonly fieldErrors: FormFieldErrors<Values>;
      readonly firstInvalidField: keyof Values | null;
    }
  | { readonly kind: 'needs-confirmation'; readonly confirm: ActionConfirmation }
  | { readonly kind: 'ok'; readonly values: Values; readonly message: string | undefined }
  | {
      readonly kind: 'field-errors';
      readonly fieldErrors: FormFieldErrors<Values>;
      readonly firstInvalidField: keyof Values | null;
      readonly message: string | undefined;
    }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'stale' };

export type ValidatableControlLike = {
  readonly checkValidity?: (() => boolean) | undefined;
  readonly validationMessage?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly getAttribute?: ((name: string) => string | null) | undefined;
};

function escapeCssAttrValue(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"');
}

/**
 * Inspects registered field controls (and any matching native form controls) for HTML5 constraint violations
 * (`required`, `type="email"`, `pattern`, `minLength`, `maxLength`) so `<form noValidate>` still enforces native
 * constraints and routes messages through `Field.Error`.
 */
export function collectNativeFieldErrors<Values extends FormValues>(
  registry: ReadonlyMap<keyof Values, ValidatableControlLike>,
  formElement?: { readonly querySelectorAll?: (selector: string) => ArrayLike<ValidatableControlLike> } | null,
  values?: Values,
): FormFieldErrors<Values> {
  const errors: Partial<Record<keyof Values, string>> = {};

  for (const [field, control] of registry) {
    if (control.disabled === true) {
      continue;
    }

    if (typeof control.checkValidity === 'function' && !control.checkValidity()) {
      const message = control.validationMessage?.trim();

      errors[field] = message !== undefined && message.length > 0 ? message : 'Please fill out this field.';
      continue;
    }

    let matchedNativeInvalid = false;

    if (formElement !== undefined && formElement !== null && typeof formElement.querySelectorAll === 'function') {
      const selector = `[name="${escapeCssAttrValue(String(field))}"]`;
      const namedControls = formElement.querySelectorAll(selector);

      for (let index = 0; index < namedControls.length; index += 1) {
        const candidate = namedControls[index];

        if (candidate === undefined || candidate === control || candidate.disabled === true) {
          continue;
        }

        if (typeof candidate.checkValidity === 'function' && !candidate.checkValidity()) {
          const message = candidate.validationMessage?.trim();

          errors[field] = message !== undefined && message.length > 0 ? message : 'Please fill out this field.';
          matchedNativeInvalid = true;
          break;
        }
      }
    }

    if (matchedNativeInvalid) {
      continue;
    }

    if (values !== undefined && control.getAttribute?.('aria-required') === 'true') {
      const raw = values[field];
      const isMissing =
        raw === null || raw === undefined || raw === false || (typeof raw === 'string' && raw.trim().length === 0);

      if (isMissing) {
        errors[field] = 'This field is required.';
      }
    }
  }

  return normalizeFieldErrors(errors);
}

export type FormDialogDismissalDecision =
  | { readonly kind: 'blocked' }
  | { readonly kind: 'confirm-discard' }
  | { readonly kind: 'close' };

export type ComboboxOption<Value extends string = string> = {
  readonly value: Value;
  readonly label: string;
  readonly disabled?: boolean | undefined;
  readonly keywords?: ReadonlyArray<string> | undefined;
};

export const DEFAULT_DISCARD_TITLE = 'Discard unsaved changes?';
export const DEFAULT_DISCARD_DESCRIPTION = 'Your unsaved edits will be lost if you close this dialog.';
export const DEFAULT_DISCARD_CONFIRM_LABEL = 'Discard changes';
export const DEFAULT_DISCARD_CANCEL_LABEL = 'Keep editing';

/** Creates a clean form draft snapshot initialized from `initialValue` for `recordKey`. */
export function createFormDraftState<Values extends FormValues>(
  initialValue: Values,
  recordKey: string | undefined,
): FormDraftState<Values> {
  const snapshot = { ...initialValue };

  return {
    recordKey,
    baseline: snapshot,
    values: { ...snapshot },
    dirtyFields: new Set<keyof Values>(),
    fieldErrors: {},
    formStatus: null,
  };
}

function areShallowEqualValues<Values extends FormValues>(left: Values, right: Values): boolean {
  if (Object.is(left, right)) {
    return true;
  }

  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);

  if (leftKeys.length !== rightKeys.length) {
    return false;
  }

  for (const key of leftKeys) {
    if (!Object.hasOwn(right, key) || !Object.is(left[key], right[key])) {
      return false;
    }
  }

  return true;
}

/**
 * Reconciles an incoming `initialValue` refresh against the active draft.
 *
 * When `recordKey` changes, the draft resets completely to the new record. When `recordKey` stays the same, dirty
 * fields are preserved while untouched fields adopt the refreshed baseline.
 */
export function reconcileFormDraft<Values extends FormValues>(
  current: FormDraftState<Values>,
  nextInitialValue: Values,
  nextRecordKey: string | undefined,
): FormDraftState<Values> {
  if (current.recordKey !== nextRecordKey) {
    return createFormDraftState(nextInitialValue, nextRecordKey);
  }

  if (areShallowEqualValues(current.baseline, nextInitialValue)) {
    return current;
  }

  const nextBaseline = { ...nextInitialValue };
  const nextValues: Record<string, unknown> = { ...nextBaseline };
  const nextDirtyFields = new Set<keyof Values>();

  for (const field of current.dirtyFields) {
    const key = field as string;
    const currentValue = current.values[field];
    nextValues[key] = currentValue;

    if (!Object.is(currentValue, nextBaseline[field])) {
      nextDirtyFields.add(field);
    }
  }

  return {
    recordKey: current.recordKey,
    baseline: nextBaseline,
    values: nextValues as Values,
    dirtyFields: nextDirtyFields,
    fieldErrors: current.fieldErrors,
    formStatus: current.formStatus,
  };
}

/** Applies a single field edit, updating dirty tracking and clearing that field's stale error. */
export function applyFieldEdit<Values extends FormValues, Key extends keyof Values>(
  current: FormDraftState<Values>,
  field: Key,
  nextValue: Values[Key],
): FormDraftState<Values> {
  const nextValues: Values = { ...current.values, [field]: nextValue };
  const nextDirtyFields = new Set(current.dirtyFields);

  if (Object.is(nextValue, current.baseline[field])) {
    nextDirtyFields.delete(field);
  } else {
    nextDirtyFields.add(field);
  }

  const nextFieldErrors = { ...current.fieldErrors };
  delete nextFieldErrors[field];

  const nextFormStatus = current.formStatus?.status === 'pending' ? current.formStatus : null;

  return {
    ...current,
    values: nextValues,
    dirtyFields: nextDirtyFields,
    fieldErrors: nextFieldErrors,
    formStatus: nextFormStatus,
  };
}

/** Filters out empty or undefined messages so error maps only contain active errors. */
export function normalizeFieldErrors<Values extends FormValues>(
  raw: FormFieldErrors<Values> | null | undefined,
): FormFieldErrors<Values> {
  if (raw === null || raw === undefined) {
    return {};
  }

  const normalized: Partial<Record<keyof Values, string>> = {};

  for (const key of Object.keys(raw) as Array<keyof Values>) {
    const message = raw[key];

    if (typeof message === 'string' && message.trim().length > 0) {
      normalized[key] = message;
    }
  }

  return normalized;
}

/** Returns the first key in `fieldErrors`, preferring `preferredOrder` when provided. */
export function findFirstInvalidField<Values extends FormValues>(
  fieldErrors: FormFieldErrors<Values>,
  preferredOrder?: ReadonlyArray<keyof Values>,
): keyof Values | null {
  if (preferredOrder !== undefined) {
    for (const key of preferredOrder) {
      const message = fieldErrors[key];

      if (typeof message === 'string' && message.trim().length > 0) {
        return key;
      }
    }
  }

  for (const key of Object.keys(fieldErrors) as Array<keyof Values>) {
    const message = fieldErrors[key];

    if (typeof message === 'string' && message.trim().length > 0) {
      return key;
    }
  }

  return null;
}

/** Formats an unexpected thrown error into a non-empty user-facing message. */
export function formatFormSubmitError(caught: unknown): string {
  if (caught instanceof Error && caught.message.trim().length > 0) {
    return caught.message;
  }

  if (typeof caught === 'string' && caught.trim().length > 0) {
    return caught;
  }

  return 'Could not save changes. Please try again.';
}

/**
 * Applies a completed submit result to the draft, preserving dirty edits on failure and rebasing on success.
 *
 * On success, submitted dirty fields advance the baseline to their submitted values while untouched fields retain
 * any newer `initialValue` refreshes and any post-submit local edits stay dirty against the rebased baseline.
 */
export function applySubmitResult<Values extends FormValues>(
  current: FormDraftState<Values>,
  submittedValues: Values,
  result: FormSubmitResult<Values>,
  submittedDirtyFields?: ReadonlySet<keyof Values>,
): FormDraftState<Values> {
  if (result.status === 'ok') {
    const dirtyAtSubmit = submittedDirtyFields ?? current.dirtyFields;
    const allKeys = new Set<keyof Values>([
      ...(Object.keys(current.baseline) as Array<keyof Values>),
      ...(Object.keys(current.values) as Array<keyof Values>),
      ...(Object.keys(submittedValues) as Array<keyof Values>),
    ]);
    const nextBaseline: Record<string, unknown> = {};
    const nextValues: Record<string, unknown> = {};
    const nextDirtyFields = new Set<keyof Values>();

    for (const field of allKeys) {
      const key = field as string;
      const wasSubmittedDirty = dirtyAtSubmit.has(field);
      const baselineVal = wasSubmittedDirty
        ? submittedValues[field]
        : Object.hasOwn(current.baseline, key)
          ? current.baseline[field]
          : submittedValues[field];
      const currentVal = Object.hasOwn(current.values, key) ? current.values[field] : baselineVal;

      nextBaseline[key] = baselineVal;
      nextValues[key] = currentVal;

      if (!Object.is(currentVal, baselineVal)) {
        nextDirtyFields.add(field);
      }
    }

    return {
      recordKey: current.recordKey,
      baseline: nextBaseline as Values,
      values: nextValues as Values,
      dirtyFields: nextDirtyFields,
      fieldErrors: {},
      formStatus:
        result.message !== undefined && result.message.trim().length > 0
          ? { status: 'success', message: result.message }
          : null,
    };
  }

  if (result.status === 'field-errors') {
    const fieldErrors = normalizeFieldErrors(result.fieldErrors);
    const hasFieldErrors = Object.keys(fieldErrors).length > 0;
    const message =
      result.message !== undefined && result.message.trim().length > 0
        ? result.message
        : hasFieldErrors
          ? undefined
          : 'Please check the highlighted fields and try again.';

    return { ...current, fieldErrors, formStatus: message !== undefined ? { status: 'error', message } : null };
  }

  return {
    ...current,
    fieldErrors: {},
    formStatus: { status: 'error', message: formatFormSubmitError(result.message) },
  };
}

/** Decides whether a `FormDialog` dismiss request closes immediately, prompts to discard, or is blocked mid-submit. */
export function resolveFormDialogDismissal(input: {
  readonly isSubmitting: boolean;
  readonly isDirty: boolean;
}): FormDialogDismissalDecision {
  if (input.isSubmitting) {
    return { kind: 'blocked' };
  }

  if (input.isDirty) {
    return { kind: 'confirm-discard' };
  }

  return { kind: 'close' };
}

/** Checks whether a candidate `ComboboxControl` value is selectable against the current option list. */
export function isComboboxValueSelectable<Value extends string>(
  items: ReadonlyArray<ComboboxOption<Value>>,
  nextValue: Value | null,
): boolean {
  if (nextValue === null) {
    return true;
  }

  const matched = items.find((item) => item.value === nextValue);

  if (matched === undefined) {
    return true;
  }

  return matched.disabled !== true;
}

/** Resolves a combobox value to its display label using current items, a known-label cache, or the raw value. */
export function resolveComboboxLabel<Value extends string>(
  value: Value,
  items: ReadonlyArray<ComboboxOption<Value>>,
  knownLabels?: ReadonlyMap<Value, string>,
): string {
  const active = items.find((item) => item.value === value);

  if (active !== undefined) {
    return active.label;
  }

  const cached = knownLabels?.get(value);

  if (cached !== undefined) {
    return cached;
  }

  return value;
}

export type FormTransactionControllerOptions<Values extends FormValues> = {
  readonly initialValue: Values;
  readonly recordKey?: string | undefined;
  readonly validate?: ((values: Values) => FormFieldErrors<Values> | null | undefined) | undefined;
  readonly validateNative?: ((values: Values) => FormFieldErrors<Values> | null | undefined) | undefined;
  readonly confirm?: ActionConfirmation | undefined;
  readonly onSubmit: (values: Values) => Promise<FormSubmitResult<Values>>;
  readonly fieldOrder?: (() => ReadonlyArray<keyof Values>) | undefined;
};

export type FormTransactionController<Values extends FormValues> = {
  readonly getState: () => FormDraftState<Values>;
  readonly isDirty: () => boolean;
  readonly isSubmitting: () => boolean;
  readonly setFieldValue: <Key extends keyof Values>(field: Key, value: Values[Key]) => FormDraftState<Values>;
  readonly syncRecord: (nextInitialValue: Values, nextRecordKey: string | undefined) => FormDraftState<Values>;
  readonly reset: () => FormDraftState<Values>;
  readonly submit: (options?: { readonly confirmed?: boolean | undefined }) => Promise<FormSubmitOutcome<Values>>;
};

/**
 * Synchronous-lock transaction controller for `Form`. Guarantees that concurrent submissions are dropped before
 * `onSubmit` runs, validation runs before confirmation or submission, and dirty edits survive same-record refreshes
 * and failed submissions.
 */
export function createFormTransactionController<Values extends FormValues>(
  options: FormTransactionControllerOptions<Values>,
): FormTransactionController<Values> {
  let state = createFormDraftState(options.initialValue, options.recordKey);
  let submitting = false;
  let generation = 0;

  async function submit(submitOptions?: {
    readonly confirmed?: boolean | undefined;
  }): Promise<FormSubmitOutcome<Values>> {
    if (submitting) {
      return { kind: 'locked' };
    }

    const fieldOrder = options.fieldOrder?.();
    const nativeErrors = normalizeFieldErrors(options.validateNative?.(state.values));
    const customErrors = normalizeFieldErrors(options.validate?.(state.values));
    const validationErrors = normalizeFieldErrors({ ...nativeErrors, ...customErrors });
    const firstValidationField = findFirstInvalidField(validationErrors, fieldOrder);

    if (firstValidationField !== null) {
      state = { ...state, fieldErrors: validationErrors, formStatus: null };

      return { kind: 'validation-error', fieldErrors: validationErrors, firstInvalidField: firstValidationField };
    }

    if (options.confirm !== undefined && submitOptions?.confirmed !== true) {
      state = { ...state, fieldErrors: {} };

      return { kind: 'needs-confirmation', confirm: options.confirm };
    }

    submitting = true;
    const submitGeneration = generation;
    const submittedValues = { ...state.values };
    const submittedDirtyFields = new Set(state.dirtyFields);
    state = { ...state, fieldErrors: {}, formStatus: { status: 'pending', message: 'Saving…' } };

    try {
      const result = await options.onSubmit(submittedValues);

      if (submitGeneration !== generation) {
        return { kind: 'stale' };
      }

      state = applySubmitResult(state, submittedValues, result, submittedDirtyFields);

      if (result.status === 'ok') {
        return { kind: 'ok', values: submittedValues, message: result.message };
      }

      if (result.status === 'field-errors') {
        const firstInvalidField = findFirstInvalidField(state.fieldErrors, fieldOrder);

        return {
          kind: 'field-errors',
          fieldErrors: state.fieldErrors,
          firstInvalidField,
          message: state.formStatus?.message,
        };
      }

      return { kind: 'error', message: state.formStatus?.message ?? formatFormSubmitError(result.message) };
    } catch (caught: unknown) {
      if (submitGeneration !== generation) {
        return { kind: 'stale' };
      }

      const message = formatFormSubmitError(caught);
      state = applySubmitResult(state, submittedValues, { status: 'error', message }, submittedDirtyFields);

      return { kind: 'error', message };
    } finally {
      if (submitGeneration === generation) {
        submitting = false;
      }
    }
  }

  return {
    getState: () => state,
    isDirty: () => state.dirtyFields.size > 0,
    isSubmitting: () => submitting,
    setFieldValue: (field, value) => {
      state = applyFieldEdit(state, field, value);

      return state;
    },
    syncRecord: (nextInitialValue, nextRecordKey) => {
      if (state.recordKey !== nextRecordKey) {
        generation += 1;
        submitting = false;
      }

      state = reconcileFormDraft(state, nextInitialValue, nextRecordKey);

      return state;
    },
    reset: () => {
      generation += 1;
      submitting = false;
      state = createFormDraftState(state.baseline, state.recordKey);

      return state;
    },
    submit,
  };
}
