import * as stylex from '@stylexjs/stylex';
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FormEvent, HTMLAttributes, InputHTMLAttributes, ReactNode, RefObject } from 'react';
import { Button, Stack } from '../../core/src/index.ts';
import type { ActionConfirmation, MutationConsequenceProps } from '../../foundations/src/action.ts';
import type { ControlDensity } from '../../foundations/src/control-density.ts';
import { toast } from '../../foundations/src/notifications.ts';
import { createSurface } from '../../foundations/src/surface-descriptor.ts';
import type { Surface } from '../../foundations/src/surface-descriptor.ts';
import { spacing } from '../../foundations/src/tokens.stylex.ts';
import { ConfirmDialog } from '../../overlays/src/confirm-dialog.tsx';
import { Dialog } from '../../overlays/src/dialog.tsx';
import { ComboboxControl } from './combobox-control.tsx';
import type { ComboboxControlProps, ComboboxOption } from './combobox-control.tsx';
import { FormActions } from './form-actions.tsx';
import { FormStatus } from './form-status.tsx';
import {
  applyFieldEdit,
  applySubmitResult,
  collectNativeFieldErrors,
  createFormDraftState,
  DEFAULT_DISCARD_CANCEL_LABEL,
  DEFAULT_DISCARD_CONFIRM_LABEL,
  DEFAULT_DISCARD_DESCRIPTION,
  DEFAULT_DISCARD_TITLE,
  findFirstInvalidField,
  formatFormSubmitError,
  normalizeFieldErrors,
  reconcileFormDraft,
  resolveFormDialogDismissal,
} from './form-transaction-model.ts';
import type {
  FormDraftState,
  FormFieldErrors,
  FormStatusBanner,
  FormSubmitResult,
  FormValues,
} from './form-transaction-model.ts';
import { Field, Input, Textarea } from './forms.tsx';
import { SelectControl } from './select-control.tsx';
import type { SelectOption } from './select-control.tsx';
import { Checkbox, Switch } from './selection.tsx';

export type { FormFieldErrors, FormStatusBanner, FormSubmitResult, FormValues };

const styles = stylex.create({
  form: { display: 'block', minWidth: 0 },
  toggleRow: { display: 'flex', alignItems: 'center', gap: spacing.sm, minWidth: 0 },
  dialogBody: { display: 'grid', gap: spacing.lg, minWidth: 0 },
  dialogHeader: { display: 'grid', gap: spacing.xs, minWidth: 0 },
});

type ForbiddenFieldOverrides = { readonly style?: never; readonly className?: never; readonly render?: never };

export type FormContextValue<Values extends FormValues = FormValues> = {
  readonly values: Values;
  readonly fieldErrors: FormFieldErrors<Values>;
  readonly formStatus: FormStatusBanner | null;
  readonly isDirty: boolean;
  readonly isSubmitting: boolean;
  readonly isDisabled: boolean;
  readonly dirtyFields: ReadonlySet<keyof Values>;
  readonly setFieldValue: <Key extends keyof Values>(name: Key, value: Values[Key]) => void;
  readonly setFieldError: (name: keyof Values, message: string | undefined) => void;
  readonly reset: () => void;
  readonly registerField: (name: keyof Values, element: HTMLElement | null) => void;
};

export type FormLifecycleState = { readonly isDirty: boolean; readonly isSubmitting: boolean };

type FormSuccessResult<Values extends FormValues> = Extract<FormSubmitResult<Values>, { readonly status: 'ok' }>;

type FormBaseProps<Values extends FormValues> = {
  /** Resets dirty edits only when `recordKey` changes; refreshes with the same key preserve dirty fields. */
  readonly recordKey?: string | undefined;
  readonly initialValue: Values;
  readonly validate?: ((values: Values) => FormFieldErrors<Values> | null | undefined) | undefined;
  readonly onSubmit: (values: Values) => Promise<FormSubmitResult<Values>>;
  readonly submitLabel: string;
  readonly pendingLabel?: string | undefined;
  readonly cancelLabel?: string | undefined;
  readonly onCancel?: (() => void) | undefined;
  readonly onSuccess?: ((values: Values, result: FormSuccessResult<Values>) => void) | undefined;
  /** Narrow observer invoked when dirty or submitting state changes, and reset to clean/idle on unmount. */
  readonly onLifecycleChange?: ((state: FormLifecycleState) => void) | undefined;
  readonly restoreFocusTo?: RefObject<HTMLElement | null> | undefined;
  readonly successToast?: string | undefined;
  readonly isDisabled?: boolean | undefined;
  readonly hasActionSeparator?: boolean | undefined;
  readonly actionsAlign?: 'start' | 'end' | undefined;
  readonly children: ReactNode | ((context: FormContextValue<Values>) => ReactNode);
} & ForbiddenFieldOverrides;

export type FormProps<Values extends FormValues> = FormBaseProps<Values> & MutationConsequenceProps;

export type FormDialogProps<Values extends FormValues> = Omit<FormBaseProps<Values>, 'onCancel'> & {
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
  readonly title: string;
  readonly description?: ReactNode;
  readonly discardTitle?: string | undefined;
  readonly discardDescription?: ReactNode;
  readonly discardConfirmLabel?: string | undefined;
  readonly discardCancelLabel?: string | undefined;
} & MutationConsequenceProps;

export type FormSurfaceProps<Values extends FormValues> = FormBaseProps<Values> & {
  readonly title?: string | undefined;
  readonly hideHeader?: boolean | undefined;
} & MutationConsequenceProps;

type FormLifecycleObserver = {
  readonly onSubmitSucceeded?: (() => void) | undefined;
  /** When inside `FormDialog`, the dialog's `finalFocus` owns focus return on close. */
  readonly deferFocusRestoreToDialog?: boolean | undefined;
};

const FormContext = createContext<FormContextValue<FormValues> | null>(null);

/** Reads the active host-stamped `Form` transaction state and field helpers. */
export function useFormContext<Values extends FormValues = FormValues>(): FormContextValue<Values> {
  const context = useContext(FormContext);

  if (context === null) {
    throw new Error('useFormContext must be called inside a <Form> or <FormDialog>.');
  }

  return context as unknown as FormContextValue<Values>;
}

function sortKeysByDomOrder<Values extends FormValues>(
  keys: ReadonlyArray<keyof Values>,
  registry: ReadonlyMap<keyof Values, HTMLElement>,
): Array<keyof Values> {
  return keys.toSorted((left, right) => {
    const leftElement = registry.get(left);
    const rightElement = registry.get(right);

    if (leftElement === undefined || rightElement === undefined || leftElement === rightElement) {
      return 0;
    }

    if (typeof leftElement.compareDocumentPosition !== 'function') {
      return 0;
    }

    const position = leftElement.compareDocumentPosition(rightElement);

    if ((position & 4) !== 0) {
      return -1;
    }

    if ((position & 2) !== 0) {
      return 1;
    }

    return 0;
  });
}

function escapeAttributeValue(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"');
}

function FormInner<Values extends FormValues>({
  recordKey,
  initialValue,
  validate,
  onSubmit,
  consequence = 'default',
  confirm,
  submitLabel,
  pendingLabel = 'Saving…',
  cancelLabel = 'Cancel',
  onCancel,
  onSuccess,
  restoreFocusTo,
  successToast,
  isDisabled = false,
  hasActionSeparator = false,
  actionsAlign = 'end',
  children,
  onLifecycleChange,
  onSubmitSucceeded,
  deferFocusRestoreToDialog = false,
}: FormProps<Values> & FormLifecycleObserver): ReactNode {
  const [draft, setDraft] = useState<FormDraftState<Values>>(() => createFormDraftState(initialValue, recordKey));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const draftRef = useRef(draft);
  draftRef.current = draft;

  const submittingRef = useRef(false);
  const generationRef = useRef(0);
  const isMountedRef = useRef(true);
  const isInitialMountRef = useRef(true);
  const prevRecordKeyRef = useRef(recordKey);
  const formRef = useRef<HTMLFormElement | null>(null);
  const fieldRegistryRef = useRef<Map<keyof Values, HTMLElement>>(new Map());

  const validateRef = useRef(validate);
  validateRef.current = validate;

  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;

  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  const onLifecycleChangeRef = useRef(onLifecycleChange);
  onLifecycleChangeRef.current = onLifecycleChange;

  const onSubmitSucceededRef = useRef(onSubmitSucceeded);
  onSubmitSucceededRef.current = onSubmitSucceeded;

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;

      return;
    }

    if (prevRecordKeyRef.current !== recordKey) {
      prevRecordKeyRef.current = recordKey;
      generationRef.current += 1;
      submittingRef.current = false;
      setIsSubmitting(false);
      setIsConfirmOpen(false);
      setConfirmError(null);
    }

    setDraft((previous) => {
      const next = reconcileFormDraft(previous, initialValue, recordKey);
      draftRef.current = next;

      return next;
    });
  }, [initialValue, recordKey]);

  const isDirty = draft.dirtyFields.size > 0;

  useEffect(() => {
    onLifecycleChangeRef.current?.({ isDirty, isSubmitting });
  }, [isDirty, isSubmitting]);

  useEffect(
    () => () => {
      onLifecycleChangeRef.current?.({ isDirty: false, isSubmitting: false });
    },
    [],
  );

  const registerField = useCallback((name: keyof Values, element: HTMLElement | null) => {
    if (element === null) {
      fieldRegistryRef.current.delete(name);

      return;
    }

    fieldRegistryRef.current.set(name, element);
  }, []);

  const focusFirstInvalidField = useCallback((fieldErrors: FormFieldErrors<Values>) => {
    const errorKeys = Object.keys(fieldErrors) as Array<keyof Values>;
    const orderedKeys = sortKeysByDomOrder(errorKeys, fieldRegistryRef.current);
    const firstKey = findFirstInvalidField(fieldErrors, orderedKeys);

    if (firstKey === null) {
      return;
    }

    const registered = fieldRegistryRef.current.get(firstKey);

    if (registered !== undefined) {
      registered.focus();

      return;
    }

    const fallback = formRef.current?.querySelector<HTMLElement>(`[name="${escapeAttributeValue(String(firstKey))}"]`);
    fallback?.focus();
  }, []);

  const setFieldValue = useCallback(<Key extends keyof Values>(name: Key, value: Values[Key]) => {
    setDraft((previous) => {
      const next = applyFieldEdit(previous, name, value);
      draftRef.current = next;

      return next;
    });
    setConfirmError(null);
  }, []);

  const setFieldError = useCallback((name: keyof Values, message: string | undefined) => {
    setDraft((previous) => {
      const nextFieldErrors = { ...previous.fieldErrors };

      if (message === undefined || message.trim().length === 0) {
        delete nextFieldErrors[name];
      } else {
        nextFieldErrors[name] = message;
      }

      const next = { ...previous, fieldErrors: nextFieldErrors };
      draftRef.current = next;

      return next;
    });
  }, []);

  const reset = useCallback(() => {
    generationRef.current += 1;
    submittingRef.current = false;
    setIsSubmitting(false);
    setDraft((previous) => {
      const next = createFormDraftState(previous.baseline, previous.recordKey);
      draftRef.current = next;

      return next;
    });
    setIsConfirmOpen(false);
    setConfirmError(null);
  }, []);

  const executeSubmit = useCallback(
    async (isConfirmed: boolean): Promise<void> => {
      if (submittingRef.current || isDisabled) {
        return;
      }

      const currentValues = draftRef.current.values;
      const nativeErrors = collectNativeFieldErrors<Values>(fieldRegistryRef.current, formRef.current, currentValues);
      const customErrors = normalizeFieldErrors(validateRef.current?.(currentValues));
      const validationErrors = normalizeFieldErrors({ ...nativeErrors, ...customErrors });
      const firstValidationField = findFirstInvalidField(validationErrors);

      if (firstValidationField !== null) {
        const nextDraft: FormDraftState<Values> = {
          ...draftRef.current,
          fieldErrors: validationErrors,
          formStatus: null,
        };
        draftRef.current = nextDraft;
        setDraft(nextDraft);
        setIsConfirmOpen(false);
        setConfirmError(null);
        focusFirstInvalidField(validationErrors);

        return;
      }

      if (confirm !== undefined && !isConfirmed) {
        const nextDraft: FormDraftState<Values> = { ...draftRef.current, fieldErrors: {} };
        draftRef.current = nextDraft;
        setDraft(nextDraft);
        setConfirmError(null);
        setIsConfirmOpen(true);

        return;
      }

      submittingRef.current = true;
      setIsSubmitting(true);
      setConfirmError(null);

      const submitGeneration = generationRef.current;
      const submittedValues = { ...currentValues };
      const submittedDirtyFields = new Set(draftRef.current.dirtyFields);
      const pendingDraft: FormDraftState<Values> = {
        ...draftRef.current,
        fieldErrors: {},
        formStatus: { status: 'pending', message: pendingLabel },
      };
      draftRef.current = pendingDraft;
      setDraft(pendingDraft);

      try {
        const result = await onSubmitRef.current(submittedValues);

        if (!isMountedRef.current || submitGeneration !== generationRef.current) {
          return;
        }

        const nextDraft = applySubmitResult(draftRef.current, submittedValues, result, submittedDirtyFields);
        draftRef.current = nextDraft;
        setDraft(nextDraft);

        if (result.status === 'ok') {
          setIsConfirmOpen(false);
          setConfirmError(null);

          if (successToast !== undefined && successToast.trim().length > 0) {
            toast.success({ title: successToast });
          }

          onSuccessRef.current?.(submittedValues, result);
          onSubmitSucceededRef.current?.();

          if (!deferFocusRestoreToDialog) {
            restoreFocusTo?.current?.focus();
          }

          return;
        }

        if (result.status === 'field-errors') {
          setIsConfirmOpen(false);
          setConfirmError(null);
          queueMicrotask(() => {
            if (isMountedRef.current && submitGeneration === generationRef.current) {
              focusFirstInvalidField(nextDraft.fieldErrors);
            }
          });

          return;
        }

        const errorMessage = nextDraft.formStatus?.message ?? formatFormSubmitError(result.message);
        setConfirmError(errorMessage);
      } catch (caught: unknown) {
        if (!isMountedRef.current || submitGeneration !== generationRef.current) {
          return;
        }

        const errorMessage = formatFormSubmitError(caught);
        const nextDraft = applySubmitResult(
          draftRef.current,
          submittedValues,
          { status: 'error', message: errorMessage },
          submittedDirtyFields,
        );
        draftRef.current = nextDraft;
        setDraft(nextDraft);
        setConfirmError(errorMessage);
      } finally {
        if (submitGeneration === generationRef.current) {
          submittingRef.current = false;

          if (isMountedRef.current) {
            setIsSubmitting(false);
          }
        }
      }
    },
    [
      confirm,
      deferFocusRestoreToDialog,
      focusFirstInvalidField,
      isDisabled,
      pendingLabel,
      restoreFocusTo,
      successToast,
    ],
  );

  function handleFormSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void executeSubmit(false);
  }

  const contextValue = useMemo<FormContextValue<Values>>(
    () => ({
      values: draft.values,
      fieldErrors: draft.fieldErrors,
      formStatus: draft.formStatus,
      isDirty,
      isSubmitting,
      isDisabled,
      dirtyFields: draft.dirtyFields,
      setFieldValue,
      setFieldError,
      reset,
      registerField,
    }),
    [draft, isDirty, isSubmitting, isDisabled, setFieldValue, setFieldError, reset, registerField],
  );

  const isDestructive = consequence === 'destructive';
  const confirmTone = (confirm?.tone ?? (isDestructive ? 'negative' : 'default')) === 'negative' ? 'danger' : 'neutral';

  return (
    <FormContext value={contextValue as unknown as FormContextValue<FormValues>}>
      <form ref={formRef} noValidate onSubmit={handleFormSubmit} {...stylex.props(styles.form)}>
        <Stack>
          {typeof children === 'function' ? children(contextValue) : children}
          {draft.formStatus !== null && (
            <FormStatus status={draft.formStatus.status} message={draft.formStatus.message} />
          )}
          <FormActions align={actionsAlign} hasSeparator={hasActionSeparator}>
            {onCancel !== undefined && (
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => {
                  if (submittingRef.current) {
                    return;
                  }

                  onCancel();

                  if (!deferFocusRestoreToDialog) {
                    restoreFocusTo?.current?.focus();
                  }
                }}
              >
                {cancelLabel}
              </Button>
            )}
            <Button
              type="submit"
              variant="solid"
              tone={isDestructive ? 'danger' : 'neutral'}
              disabled={isDisabled}
              isPending={isSubmitting}
              pendingLabel={pendingLabel}
            >
              {submitLabel}
            </Button>
          </FormActions>
        </Stack>
      </form>
      {confirm !== undefined && (
        <ConfirmDialog
          isOpen={isConfirmOpen}
          onOpenChange={(nextOpen) => {
            if (!nextOpen && submittingRef.current) {
              return;
            }

            if (!nextOpen) {
              setConfirmError(null);
            }

            setIsConfirmOpen(nextOpen);
          }}
          title={confirm.title}
          {...(confirm.description !== undefined && { description: confirm.description })}
          confirmLabel={confirm.confirmLabel ?? submitLabel}
          tone={confirmTone}
          {...(confirm.requireTypedMatch !== undefined && { requireTypedMatch: confirm.requireTypedMatch })}
          isPending={isSubmitting}
          {...(confirmError !== null && { error: confirmError })}
          onConfirm={() => {
            void executeSubmit(true);
          }}
        />
      )}
    </FormContext>
  );
}

/**
 * Host-stamped edit transaction form. Owns dirty-draft tracking across `recordKey` changes, synchronous double-submit
 * locking, client and server field validation with first-invalid-field focus, optional consequential confirmation,
 * `FormStatus` banners, success toasts, and focus restoration.
 */
export function Form<Values extends FormValues>(props: FormProps<Values>): ReactNode {
  return <FormInner<Values> {...props} />;
}

/**
 * Host-stamped modal edit dialog wrapping `Form` inside `Dialog`. Owns clean vs dirty dismissal (prompting
 * `"Discard unsaved changes?"` on Cancel, Escape, or backdrop press when dirty), blocks dismissal while submitting,
 * and restores focus on close.
 */
export function FormDialog<Values extends FormValues>({
  isOpen,
  onOpenChange,
  title,
  description,
  discardTitle = DEFAULT_DISCARD_TITLE,
  discardDescription = DEFAULT_DISCARD_DESCRIPTION,
  discardConfirmLabel = DEFAULT_DISCARD_CONFIRM_LABEL,
  discardCancelLabel = DEFAULT_DISCARD_CANCEL_LABEL,
  recordKey,
  restoreFocusTo,
  cancelLabel = 'Cancel',
  onLifecycleChange,
  ...formProps
}: FormDialogProps<Values>): ReactNode {
  const [prevOpen, setPrevOpen] = useState(isOpen);
  const [openSession, setOpenSession] = useState(0);
  const [lifecycle, setLifecycle] = useState<FormLifecycleState>({ isDirty: false, isSubmitting: false });
  const [isDiscardOpen, setIsDiscardOpen] = useState(false);

  const onLifecycleChangeRef = useRef(onLifecycleChange);
  onLifecycleChangeRef.current = onLifecycleChange;

  const handleLifecycleChange = useCallback((next: FormLifecycleState) => {
    setLifecycle((prev) => (prev.isDirty === next.isDirty && prev.isSubmitting === next.isSubmitting ? prev : next));
    onLifecycleChangeRef.current?.(next);
  }, []);

  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen);

    if (isOpen) {
      setOpenSession((session) => session + 1);
      setIsDiscardOpen(false);
    }
  }

  const requestClose = useCallback(() => {
    const decision = resolveFormDialogDismissal(lifecycle);

    if (decision.kind === 'blocked') {
      return;
    }

    if (decision.kind === 'confirm-discard') {
      setIsDiscardOpen(true);

      return;
    }

    setIsDiscardOpen(false);
    onOpenChange(false);
  }, [lifecycle, onOpenChange]);

  const handleSubmitSucceeded = useCallback(() => {
    setIsDiscardOpen(false);
    onOpenChange(false);
  }, [onOpenChange]);

  const effectiveRecordKey = `${recordKey ?? '__form-dialog__'}::${openSession}`;
  const isDismissible = !lifecycle.isSubmitting && !lifecycle.isDirty;

  return (
    <>
      <Dialog.Root
        open={isOpen}
        dismissible={isDismissible}
        closeOnOutsidePress={isDismissible}
        onDismissAttempt={requestClose}
        onOpenChange={(nextOpen, details) => {
          if (!nextOpen) {
            const decision = resolveFormDialogDismissal(lifecycle);

            if (decision.kind === 'blocked') {
              details.cancel();

              return;
            }

            if (decision.kind === 'confirm-discard') {
              details.cancel();
              setIsDiscardOpen(true);

              return;
            }

            setIsDiscardOpen(false);
            onOpenChange(false);

            return;
          }

          onOpenChange(true);
        }}
      >
        <Dialog.Backdrop />
        <Dialog.Popup finalFocus={restoreFocusTo !== undefined ? () => restoreFocusTo.current : 'trigger'}>
          <div {...stylex.props(styles.dialogBody)}>
            <div {...stylex.props(styles.dialogHeader)}>
              <Dialog.Title>{title}</Dialog.Title>
              {description !== undefined && description !== null && description !== '' && (
                <Dialog.Description>{description}</Dialog.Description>
              )}
            </div>
            <FormInner<Values>
              {...(formProps as FormProps<Values>)}
              recordKey={effectiveRecordKey}
              cancelLabel={cancelLabel}
              onCancel={requestClose}
              restoreFocusTo={restoreFocusTo}
              onLifecycleChange={handleLifecycleChange}
              onSubmitSucceeded={handleSubmitSucceeded}
              deferFocusRestoreToDialog
            />
          </div>
        </Dialog.Popup>
      </Dialog.Root>
      <ConfirmDialog
        isOpen={isDiscardOpen}
        onOpenChange={setIsDiscardOpen}
        title={discardTitle}
        description={discardDescription}
        confirmLabel={discardConfirmLabel}
        cancelLabel={discardCancelLabel}
        tone="danger"
        onConfirm={() => {
          setIsDiscardOpen(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}

/** Creates a reading-bleed opaque `Surface<'form', Data>` wrapping a host-stamped `Form`. */
export function formSurface<Values extends FormValues, Data = unknown>({
  title,
  ...formProps
}: Omit<FormSurfaceProps<Values>, 'hideHeader'>): Surface<'form', Data> {
  return createSurface({
    kind: 'form',
    bleed: 'reading',
    ...(title !== undefined && { title }),
    render: () => <Form<Values> {...(formProps as FormProps<Values>)} />,
    renderPlaceholder: () => <div aria-hidden {...stylex.props(styles.form)} />,
  });
}

type SharedFormFieldProps<Name extends string> = {
  readonly name: Name;
  readonly label: string;
  readonly hint?: string | undefined;
  readonly required?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly readOnly?: boolean | undefined;
} & ForbiddenFieldOverrides;

export type FormFieldTextProps<Name extends string = string> = SharedFormFieldProps<Name> & {
  readonly placeholder?: string | undefined;
  readonly type?: InputHTMLAttributes<HTMLInputElement>['type'];
  readonly autoComplete?: string | undefined;
  readonly inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
  readonly maxLength?: number | undefined;
  readonly minLength?: number | undefined;
  readonly pattern?: string | undefined;
  readonly density?: ControlDensity | undefined;
  readonly isSensitive?: boolean | undefined;
};

export type FormFieldTextareaProps<Name extends string = string> = SharedFormFieldProps<Name> & {
  readonly placeholder?: string | undefined;
  readonly rows?: number | undefined;
  readonly maxLength?: number | undefined;
  readonly isCompact?: boolean | undefined;
  readonly shouldGrow?: boolean | undefined;
  readonly isSensitive?: boolean | undefined;
};

export type FormFieldSelectProps<
  Value extends string = string,
  Name extends string = string,
> = SharedFormFieldProps<Name> & {
  readonly items: ReadonlyArray<SelectOption<Value>>;
  readonly placeholder?: string | undefined;
  readonly density?: ControlDensity | undefined;
  readonly align?: 'start' | 'end' | undefined;
};

export type FormFieldCheckboxProps<Name extends string = string> = SharedFormFieldProps<Name>;

export type FormFieldSwitchProps<Name extends string = string> = SharedFormFieldProps<Name>;

export type FormFieldComboboxProps<
  Value extends string = string,
  Name extends string = string,
> = SharedFormFieldProps<Name> &
  Pick<
    ComboboxControlProps<Value>,
    | 'items'
    | 'loadOptions'
    | 'debounceMs'
    | 'minQueryLength'
    | 'loadImmediately'
    | 'placeholder'
    | 'emptyLabel'
    | 'loadingLabel'
    | 'errorLabel'
    | 'retryLabel'
    | 'isLoading'
    | 'query'
    | 'defaultQuery'
    | 'onQueryChange'
    | 'filter'
    | 'isClearable'
    | 'density'
    | 'align'
  > & { readonly isDisabled?: boolean | undefined };

function FormFieldText<Name extends string = string>({
  name,
  label,
  hint,
  required = false,
  disabled = false,
  readOnly = false,
  placeholder,
  type,
  autoComplete,
  inputMode,
  maxLength,
  minLength,
  pattern,
  density = 'standard',
  isSensitive = false,
}: FormFieldTextProps<Name>): ReactNode {
  const form = useFormContext();
  const rawValue = form.values[name];
  const value = typeof rawValue === 'string' || typeof rawValue === 'number' ? String(rawValue) : '';
  const error = form.fieldErrors[name];
  const hasError = error !== undefined && error.trim().length > 0;
  const effectiveDisabled = disabled || form.isDisabled || form.isSubmitting;

  const ref = useCallback(
    (element: HTMLInputElement | null) => {
      form.registerField(name, element);
    },
    [form, name],
  );

  return (
    <Field.Root name={name} disabled={effectiveDisabled} invalid={hasError} isSensitive={isSensitive}>
      <Field.Label>{label}</Field.Label>
      <Input
        ref={ref}
        name={name}
        value={value}
        onValueChange={(nextValue) => {
          form.setFieldValue(name, nextValue);
        }}
        required={required}
        disabled={effectiveDisabled}
        readOnly={readOnly}
        density={density}
        isSensitive={isSensitive}
        {...(placeholder !== undefined && { placeholder })}
        {...(type !== undefined && { type })}
        {...(autoComplete !== undefined && { autoComplete })}
        {...(inputMode !== undefined && { inputMode })}
        {...(maxLength !== undefined && { maxLength })}
        {...(minLength !== undefined && { minLength })}
        {...(pattern !== undefined && { pattern })}
      />
      {hint !== undefined && hint.trim().length > 0 && <Field.Description>{hint}</Field.Description>}
      {hasError && <Field.Error match>{error}</Field.Error>}
    </Field.Root>
  );
}

function FormFieldTextarea<Name extends string = string>({
  name,
  label,
  hint,
  required = false,
  disabled = false,
  readOnly = false,
  placeholder,
  rows,
  maxLength,
  isCompact = false,
  shouldGrow = false,
  isSensitive = false,
}: FormFieldTextareaProps<Name>): ReactNode {
  const form = useFormContext();
  const rawValue = form.values[name];
  const value = typeof rawValue === 'string' || typeof rawValue === 'number' ? String(rawValue) : '';
  const error = form.fieldErrors[name];
  const hasError = error !== undefined && error.trim().length > 0;
  const effectiveDisabled = disabled || form.isDisabled || form.isSubmitting;

  const ref = useCallback(
    (element: HTMLTextAreaElement | null) => {
      form.registerField(name, element);
    },
    [form, name],
  );

  return (
    <Field.Root name={name} disabled={effectiveDisabled} invalid={hasError} isSensitive={isSensitive}>
      <Field.Label>{label}</Field.Label>
      <Textarea
        ref={ref}
        name={name}
        value={value}
        onValueChange={(nextValue) => {
          form.setFieldValue(name, nextValue);
        }}
        required={required}
        disabled={effectiveDisabled}
        readOnly={readOnly}
        isCompact={isCompact}
        shouldGrow={shouldGrow}
        isSensitive={isSensitive}
        {...(placeholder !== undefined && { placeholder })}
        {...(rows !== undefined && { rows })}
        {...(maxLength !== undefined && { maxLength })}
      />
      {hint !== undefined && hint.trim().length > 0 && <Field.Description>{hint}</Field.Description>}
      {hasError && <Field.Error match>{error}</Field.Error>}
    </Field.Root>
  );
}

function FormFieldSelect<Value extends string = string, Name extends string = string>({
  name,
  label,
  items,
  hint,
  placeholder,
  required = false,
  disabled = false,
  readOnly = false,
  density = 'standard',
  align = 'start',
}: FormFieldSelectProps<Value, Name>): ReactNode {
  const form = useFormContext();
  const controlId = useId();
  const rawValue = form.values[name];
  const value = typeof rawValue === 'string' ? (rawValue as Value) : null;
  const error = form.fieldErrors[name];
  const hasError = error !== undefined && error.trim().length > 0;
  const effectiveDisabled = disabled || form.isDisabled || form.isSubmitting;

  const ref = useCallback(
    (element: HTMLButtonElement | null) => {
      form.registerField(name, element);
    },
    [form, name],
  );

  return (
    <Field.Root name={name} disabled={effectiveDisabled} invalid={hasError}>
      <Field.Label htmlFor={controlId}>{label}</Field.Label>
      {readOnly ? (
        <SelectControl<Value>
          ref={ref}
          id={controlId}
          name={name}
          label={label}
          items={items}
          value={value}
          readOnly
          disabled={effectiveDisabled}
          required={required}
          density={density}
          align={align}
          {...(placeholder !== undefined && { placeholder })}
        />
      ) : (
        <SelectControl<Value>
          ref={ref}
          id={controlId}
          name={name}
          label={label}
          items={items}
          value={value}
          onValueChange={(nextValue) => {
            form.setFieldValue(name, nextValue);
          }}
          disabled={effectiveDisabled}
          required={required}
          density={density}
          align={align}
          {...(placeholder !== undefined && { placeholder })}
        />
      )}
      {hint !== undefined && hint.trim().length > 0 && <Field.Description>{hint}</Field.Description>}
      {hasError && <Field.Error match>{error}</Field.Error>}
    </Field.Root>
  );
}

function FormFieldCheckbox<Name extends string = string>({
  name,
  label,
  hint,
  required = false,
  disabled = false,
  readOnly = false,
}: FormFieldCheckboxProps<Name>): ReactNode {
  const form = useFormContext();
  const checked = Boolean(form.values[name]);
  const error = form.fieldErrors[name];
  const hasError = error !== undefined && error.trim().length > 0;
  const effectiveDisabled = disabled || form.isDisabled || form.isSubmitting;

  const ref = useCallback(
    (element: HTMLButtonElement | null) => {
      form.registerField(name, element);
    },
    [form, name],
  );

  return (
    <Field.Root name={name} disabled={effectiveDisabled} invalid={hasError}>
      <div {...stylex.props(styles.toggleRow)}>
        <Checkbox.Root
          ref={ref}
          name={name}
          checked={checked}
          onCheckedChange={(nextChecked) => {
            form.setFieldValue(name, nextChecked);
          }}
          disabled={effectiveDisabled}
          readOnly={readOnly}
          required={required}
        >
          <Checkbox.Indicator />
        </Checkbox.Root>
        <Field.Label>{label}</Field.Label>
      </div>
      {hint !== undefined && hint.trim().length > 0 && <Field.Description>{hint}</Field.Description>}
      {hasError && <Field.Error match>{error}</Field.Error>}
    </Field.Root>
  );
}

function FormFieldSwitch<Name extends string = string>({
  name,
  label,
  hint,
  required = false,
  disabled = false,
  readOnly = false,
}: FormFieldSwitchProps<Name>): ReactNode {
  const form = useFormContext();
  const checked = Boolean(form.values[name]);
  const error = form.fieldErrors[name];
  const hasError = error !== undefined && error.trim().length > 0;
  const effectiveDisabled = disabled || form.isDisabled || form.isSubmitting;

  const ref = useCallback(
    (element: HTMLButtonElement | null) => {
      form.registerField(name, element);
    },
    [form, name],
  );

  return (
    <Field.Root name={name} disabled={effectiveDisabled} invalid={hasError}>
      <div {...stylex.props(styles.toggleRow)}>
        <Switch.Root
          ref={ref}
          name={name}
          checked={checked}
          onCheckedChange={(nextChecked) => {
            form.setFieldValue(name, nextChecked);
          }}
          disabled={effectiveDisabled}
          readOnly={readOnly}
          required={required}
        >
          <Switch.Thumb />
        </Switch.Root>
        <Field.Label>{label}</Field.Label>
      </div>
      {hint !== undefined && hint.trim().length > 0 && <Field.Description>{hint}</Field.Description>}
      {hasError && <Field.Error match>{error}</Field.Error>}
    </Field.Root>
  );
}

function FormFieldCombobox<Value extends string = string, Name extends string = string>({
  name,
  label,
  items,
  loadOptions,
  debounceMs,
  minQueryLength,
  loadImmediately,
  hint,
  placeholder,
  emptyLabel,
  loadingLabel,
  errorLabel,
  retryLabel,
  isLoading,
  required = false,
  disabled = false,
  isDisabled = false,
  readOnly = false,
  query,
  defaultQuery,
  onQueryChange,
  filter,
  isClearable,
  density = 'standard',
  align = 'start',
}: FormFieldComboboxProps<Value, Name>): ReactNode {
  const form = useFormContext();
  const rawValue = form.values[name];
  const value = typeof rawValue === 'string' ? (rawValue as Value) : null;
  const error = form.fieldErrors[name];
  const effectiveDisabled = disabled || isDisabled || form.isDisabled || form.isSubmitting;

  const ref = useCallback(
    (element: HTMLInputElement | null) => {
      form.registerField(name, element);
    },
    [form, name],
  );

  const sharedProps = {
    ref,
    name,
    label,
    value,
    isDisabled: effectiveDisabled,
    required,
    density,
    align,
    ...(items !== undefined && { items }),
    ...(loadOptions !== undefined && { loadOptions }),
    ...(debounceMs !== undefined && { debounceMs }),
    ...(minQueryLength !== undefined && { minQueryLength }),
    ...(loadImmediately !== undefined && { loadImmediately }),
    ...(hint !== undefined && { hint }),
    ...(error !== undefined && { error }),
    ...(placeholder !== undefined && { placeholder }),
    ...(emptyLabel !== undefined && { emptyLabel }),
    ...(loadingLabel !== undefined && { loadingLabel }),
    ...(errorLabel !== undefined && { errorLabel }),
    ...(retryLabel !== undefined && { retryLabel }),
    ...(isLoading !== undefined && { isLoading }),
    ...(query !== undefined && { query }),
    ...(defaultQuery !== undefined && { defaultQuery }),
    ...(onQueryChange !== undefined && { onQueryChange }),
    ...(filter !== undefined && { filter }),
    ...(isClearable !== undefined && { isClearable }),
  };

  if (readOnly) {
    return <ComboboxControl<Value> {...sharedProps} readOnly />;
  }

  return (
    <ComboboxControl<Value>
      {...sharedProps}
      onValueChange={(nextValue) => {
        form.setFieldValue(name, nextValue);
      }}
    />
  );
}

/** Typed closed form field controls bound to `Form` context with required visible labels. */
export const FormField = {
  Text: FormFieldText,
  Textarea: FormFieldTextarea,
  Select: FormFieldSelect,
  Checkbox: FormFieldCheckbox,
  Switch: FormFieldSwitch,
  Combobox: FormFieldCombobox,
};

export type { ComboboxOption, ActionConfirmation };
