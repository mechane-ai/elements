import { createAsyncOptions } from '@ui-sdk/core/async-options';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import {
  collectNativeFieldErrors,
  createFormTransactionController,
  DEFAULT_DISCARD_TITLE,
  isComboboxValueSelectable,
  resolveComboboxLabel,
  resolveFormDialogDismissal,
} from '../packages/forms/src/form-transaction-model.ts';
import type {
  CheckboxRootProps,
  ComboboxControlProps,
  ComboboxLoadOptions,
  ComboboxOption,
  FormContextValue,
  FormDialogProps,
  FormFieldComboboxProps,
  FormFieldTextProps,
  FormProps,
  FormSubmitResult,
  FormSurfaceProps,
  InputProps,
  SelectControlProps,
  SwitchRootProps,
  TextareaProps,
} from '../packages/forms/src/index.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

type ProjectDraft = {
  readonly name: string;
  readonly notes: string;
  readonly role: 'viewer' | 'editor' | 'admin';
  readonly active: boolean;
  readonly model: string | null;
};

// Compile-time checks: public safe form controls forbid style, className, and render overrides.
const invalidInputStyle: InputProps = {
  // @ts-expect-error Input forbids inline style override
  style: { color: 'red' },
};

const invalidInputClassName: InputProps = {
  // @ts-expect-error Input forbids className override
  className: 'custom-input',
};

const invalidInputRender: InputProps = {
  // @ts-expect-error Input forbids render override
  render: null,
};

const invalidTextareaStyle: TextareaProps = {
  // @ts-expect-error Textarea forbids inline style override
  style: { minHeight: 120 },
};

const invalidTextareaClassName: TextareaProps = {
  // @ts-expect-error Textarea forbids className override
  className: 'custom-textarea',
};

const invalidSelectControlStyle: SelectControlProps<'a' | 'b'> = {
  label: 'Role',
  items: [
    { value: 'a', label: 'A' },
    { value: 'b', label: 'B' },
  ],
  value: 'a',
  onValueChange: () => undefined,
  // @ts-expect-error SelectControl forbids style override
  style: { width: 200 },
};

const invalidCheckboxStyle: CheckboxRootProps = {
  defaultChecked: true,
  // @ts-expect-error Checkbox.Root forbids style override
  style: { margin: 4 },
};

const invalidSwitchClassName: SwitchRootProps = {
  defaultChecked: false,
  // @ts-expect-error Switch.Root forbids className override
  className: 'custom-switch',
};

const invalidComboboxStyle: ComboboxControlProps<'compact' | 'large'> = {
  label: 'Model',
  items: [
    { value: 'compact', label: 'Compact' },
    { value: 'large', label: 'Large' },
  ],
  value: null,
  onValueChange: () => undefined,
  // @ts-expect-error ComboboxControl forbids style override
  style: { width: 320 },
};

// @ts-expect-error ComboboxControl requires a visible label
const missingComboboxLabel: ComboboxControlProps<'a'> = {
  items: [{ value: 'a', label: 'A' }],
  value: null,
  onValueChange: () => undefined,
};

// @ts-expect-error FormField.Text requires a visible label
const missingFieldLabel: FormFieldTextProps<'name'> = { name: 'name' };

// Compile-time checks: consequence: 'destructive' requires confirm on Form and FormDialog.
const validDestructiveForm: FormProps<ProjectDraft> = {
  recordKey: 'proj-1',
  initialValue: { name: 'Alpha', notes: '', role: 'editor', active: true, model: null },
  onSubmit: async () => ({ status: 'ok' }),
  consequence: 'destructive',
  confirm: { title: 'Delete project?', description: 'This cannot be undone.' },
  submitLabel: 'Delete project',
  children: null,
};

// @ts-expect-error Form with consequence: 'destructive' requires confirm
const invalidDestructiveForm: FormProps<ProjectDraft> = {
  initialValue: { name: 'Alpha', notes: '', role: 'editor', active: true, model: null },
  onSubmit: async () => ({ status: 'ok' }),
  consequence: 'destructive',
  submitLabel: 'Delete project',
  children: null,
};

// @ts-expect-error FormDialog with consequence: 'destructive' requires confirm
const invalidDestructiveFormDialog: FormDialogProps<ProjectDraft> = {
  isOpen: true,
  onOpenChange: () => undefined,
  title: 'Delete project',
  initialValue: { name: 'Alpha', notes: '', role: 'editor', active: true, model: null },
  onSubmit: async () => ({ status: 'ok' }),
  consequence: 'destructive',
  submitLabel: 'Delete project',
  children: null,
};

const validRemoteCombobox: ComboboxControlProps<'compact' | 'large'> = {
  label: 'Model',
  value: null,
  onValueChange: () => undefined,
  loadOptions: async (query, signal) => {
    void signal;

    return query.length > 0 ? [{ value: 'compact', label: 'Compact' }] : [];
  },
  debounceMs: 150,
  errorLabel: 'Could not search models.',
  retryLabel: 'Retry search',
};

const validRemoteFormFieldCombobox: FormFieldComboboxProps<'compact' | 'large', 'model'> = {
  name: 'model',
  label: 'Model',
  loadOptions: async () => [{ value: 'large', label: 'Large' }],
};

export type Stage2BFormsTypeContracts = readonly [
  typeof invalidInputStyle,
  typeof invalidInputClassName,
  typeof invalidInputRender,
  typeof invalidTextareaStyle,
  typeof invalidTextareaClassName,
  typeof invalidSelectControlStyle,
  typeof invalidCheckboxStyle,
  typeof invalidSwitchClassName,
  typeof invalidComboboxStyle,
  typeof missingComboboxLabel,
  typeof missingFieldLabel,
  typeof validDestructiveForm,
  typeof invalidDestructiveForm,
  typeof invalidDestructiveFormDialog,
  typeof validRemoteCombobox,
  typeof validRemoteFormFieldCombobox,
  FormContextValue<ProjectDraft>,
  FormSurfaceProps<ProjectDraft>,
  FormSubmitResult<ProjectDraft>,
  ComboboxLoadOptions<'compact' | 'large'>,
  ComboboxOption<'compact' | 'large'>,
];

await describe('Form transaction model, FormDialog dismissal, and ComboboxControl selection', async () => {
  await test('synchronous double-submit lock drops concurrent submissions until the in-flight request settles', async () => {
    let submitCalls = 0;
    let releaseSubmit: ((result: FormSubmitResult<{ readonly name: string }>) => void) | undefined;

    const controller = createFormTransactionController<{ readonly name: string }>({
      recordKey: 'rec-1',
      initialValue: { name: 'Initial' },
      onSubmit: () => {
        submitCalls += 1;

        return new Promise((resolveSubmit) => {
          releaseSubmit = resolveSubmit;
        });
      },
    });

    controller.setFieldValue('name', 'Updated');

    const firstAttempt = controller.submit();
    assert.equal(controller.isSubmitting(), true);
    assert.equal(submitCalls, 1);

    const concurrentAttempt = await controller.submit();
    assert.deepEqual(concurrentAttempt, { kind: 'locked' });
    assert.equal(submitCalls, 1);

    releaseSubmit?.({ status: 'ok', message: 'Saved.' });
    const settled = await firstAttempt;
    assert.equal(settled.kind, 'ok');
    assert.equal(controller.isSubmitting(), false);
    assert.equal(controller.isDirty(), false);
    assert.deepEqual(controller.getState().formStatus, { status: 'success', message: 'Saved.' });
  });

  await test('validation and server field-errors preserve draft state and identify the first invalid field', async () => {
    let submitCalls = 0;
    const controller = createFormTransactionController<{ readonly name: string; readonly notes: string }>({
      recordKey: 'rec-1',
      initialValue: { name: '', notes: '' },
      fieldOrder: () => ['name', 'notes'],
      validate: (values) => {
        const errors: { name?: string; notes?: string } = {};

        if (values.notes.trim().length < 5) {
          errors.notes = 'Enter at least 5 characters.';
        }

        if (values.name.trim().length === 0) {
          errors.name = 'Name is required.';
        }

        return errors;
      },
      onSubmit: async () => {
        submitCalls += 1;

        return {
          status: 'field-errors',
          fieldErrors: { notes: 'Notes failed server policy.' },
          message: 'Please fix the highlighted fields.',
        };
      },
    });

    const validationOutcome = await controller.submit();
    assert.equal(submitCalls, 0);
    assert.equal(validationOutcome.kind, 'validation-error');
    assert.equal(validationOutcome.firstInvalidField, 'name');
    assert.deepEqual(controller.getState().fieldErrors, {
      notes: 'Enter at least 5 characters.',
      name: 'Name is required.',
    });

    // Editing a single field clears only its error and keeps other field errors visible.
    controller.setFieldValue('name', 'Release');
    assert.deepEqual(controller.getState().fieldErrors, { notes: 'Enter at least 5 characters.' });

    controller.setFieldValue('notes', 'Long enough note');
    const serverOutcome = await controller.submit();
    assert.equal(submitCalls, 1);
    assert.equal(serverOutcome.kind, 'field-errors');
    assert.equal(serverOutcome.firstInvalidField, 'notes');
    assert.equal(controller.isDirty(), true);
    assert.deepEqual(controller.getState().values, { name: 'Release', notes: 'Long enough note' });
    assert.deepEqual(controller.getState().formStatus, {
      status: 'error',
      message: 'Please fix the highlighted fields.',
    });
  });

  await test('form-level errors and rejected promises retain the dirty draft and surface FormStatus', async () => {
    let attempt = 0;
    const controller = createFormTransactionController<{ readonly title: string }>({
      recordKey: 'doc-1',
      initialValue: { title: 'Original' },
      onSubmit: async () => {
        attempt += 1;

        if (attempt === 1) {
          return { status: 'error', message: 'Version conflict on server.' };
        }

        throw new Error('Network offline');
      },
    });

    controller.setFieldValue('title', 'Draft edit');

    const errorOutcome = await controller.submit();
    assert.deepEqual(errorOutcome, { kind: 'error', message: 'Version conflict on server.' });
    assert.equal(controller.isDirty(), true);
    assert.equal(controller.getState().values.title, 'Draft edit');
    assert.deepEqual(controller.getState().formStatus, { status: 'error', message: 'Version conflict on server.' });

    const thrownOutcome = await controller.submit();
    assert.deepEqual(thrownOutcome, { kind: 'error', message: 'Network offline' });
    assert.equal(controller.isDirty(), true);
    assert.equal(controller.getState().values.title, 'Draft edit');
    assert.deepEqual(controller.getState().formStatus, { status: 'error', message: 'Network offline' });
  });

  await test('consequential confirmation runs only after validation passes and executes after confirm', async () => {
    let submitCalls = 0;
    const controller = createFormTransactionController<{ readonly reason: string }>({
      recordKey: 'proj-9',
      initialValue: { reason: '' },
      validate: (values) => (values.reason.trim().length === 0 ? { reason: 'Enter a reason.' } : null),
      confirm: { title: 'Archive project?', tone: 'negative' },
      onSubmit: async () => {
        submitCalls += 1;

        return { status: 'ok', message: 'Archived.' };
      },
    });

    const invalidFirst = await controller.submit();
    assert.equal(invalidFirst.kind, 'validation-error');
    assert.equal(submitCalls, 0);

    controller.setFieldValue('reason', 'Superseded by v2');
    const gated = await controller.submit();
    assert.equal(gated.kind, 'needs-confirmation');
    assert.equal(submitCalls, 0);

    const confirmed = await controller.submit({ confirmed: true });
    assert.equal(confirmed.kind, 'ok');
    assert.equal(submitCalls, 1);
  });

  await test('same-record refresh preserves dirty fields while a new recordKey resets the draft', () => {
    const controller = createFormTransactionController<{
      readonly name: string;
      readonly role: 'viewer' | 'editor' | 'admin';
    }>({
      recordKey: 'record-a',
      initialValue: { name: 'Alpha', role: 'viewer' },
      onSubmit: async () => ({ status: 'ok' }),
    });

    controller.setFieldValue('name', 'Alpha edited');
    assert.equal(controller.isDirty(), true);

    // Same recordKey refresh keeps dirty `name`, while clean `role` updates to the refreshed server value.
    controller.syncRecord({ name: 'Alpha from server', role: 'editor' }, 'record-a');
    assert.equal(controller.isDirty(), true);
    assert.deepEqual(controller.getState().values, { name: 'Alpha edited', role: 'editor' });

    // Switching recordKey resets all fields, dirty flags, and errors.
    controller.syncRecord({ name: 'Beta', role: 'admin' }, 'record-b');
    assert.equal(controller.isDirty(), false);
    assert.deepEqual(controller.getState().values, { name: 'Beta', role: 'admin' });
    assert.deepEqual(controller.getState().fieldErrors, {});
    assert.equal(controller.getState().formStatus, null);
  });

  await test('FormDialog blocks dismissal while submitting, confirms discard when dirty, and closes immediately when clean', () => {
    assert.deepEqual(resolveFormDialogDismissal({ isSubmitting: true, isDirty: false }), { kind: 'blocked' });
    assert.deepEqual(resolveFormDialogDismissal({ isSubmitting: true, isDirty: true }), { kind: 'blocked' });
    assert.deepEqual(resolveFormDialogDismissal({ isSubmitting: false, isDirty: true }), { kind: 'confirm-discard' });
    assert.deepEqual(resolveFormDialogDismissal({ isSubmitting: false, isDirty: false }), { kind: 'close' });
    assert.equal(DEFAULT_DISCARD_TITLE, 'Discard unsaved changes?');

    const transactionSource = readFileSync(resolve(REPO_ROOT, 'packages/forms/src/form-transaction.tsx'), 'utf8');
    assert.match(transactionSource, /dismissible=\{isDismissible\}/);
    assert.match(transactionSource, /onDismissAttempt=\{requestClose\}/);
    assert.match(
      transactionSource,
      /finalFocus=\{restoreFocusTo !== undefined \? \(\) => restoreFocusTo\.current : 'trigger'\}/,
    );
    assert.match(transactionSource, /createSurfaceDescriptor\(\{\s*kind: 'form',\s*bleed: 'reading'/);
  });

  await test('ComboboxControl selection guards disabled items and resolves labels across remote option refreshes', () => {
    const initialItems: ReadonlyArray<ComboboxOption<'compact' | 'balanced' | 'legacy'>> = [
      { value: 'compact', label: 'Compact model' },
      { value: 'balanced', label: 'Balanced model' },
      { value: 'legacy', label: 'Legacy model', disabled: true },
    ];

    assert.equal(isComboboxValueSelectable(initialItems, 'compact'), true);
    assert.equal(isComboboxValueSelectable(initialItems, null), true);
    assert.equal(isComboboxValueSelectable(initialItems, 'legacy'), false);

    const knownLabels = new Map<'compact' | 'balanced' | 'legacy', string>(
      initialItems.map((item) => [item.value, item.label]),
    );
    const filteredRemoteItems: ReadonlyArray<ComboboxOption<'compact' | 'balanced' | 'legacy'>> = [
      { value: 'balanced', label: 'Balanced model' },
    ];

    assert.equal(resolveComboboxLabel('balanced', filteredRemoteItems, knownLabels), 'Balanced model');
    assert.equal(resolveComboboxLabel('compact', filteredRemoteItems, knownLabels), 'Compact model');
    assert.equal(resolveComboboxLabel('compact', [], undefined), 'compact');
  });

  await test('late submission from record A is ignored after recordKey changes or reset (generation guard)', async () => {
    type Rec = { readonly name: string };
    const resolvers: Array<{
      readonly resolve: (value: FormSubmitResult<Rec>) => void;
      readonly reject: (reason?: unknown) => void;
    }> = [];

    const controller = createFormTransactionController<Rec>({
      recordKey: 'record-a',
      initialValue: { name: 'Alpha' },
      onSubmit: () =>
        new Promise<FormSubmitResult<Rec>>((resolveSubmit, rejectSubmit) => {
          resolvers.push({ resolve: resolveSubmit, reject: rejectSubmit });
        }),
    });

    controller.setFieldValue('name', 'Alpha edited');
    const submitA = controller.submit();
    assert.equal(controller.isSubmitting(), true);

    // Switch to record B while record A's submit is still in flight.
    controller.syncRecord({ name: 'Beta' }, 'record-b');
    assert.equal(controller.isSubmitting(), false);
    assert.equal(controller.isDirty(), false);
    assert.deepEqual(controller.getState().values, { name: 'Beta' });

    // Edit record B and start submitting record B while A is still pending.
    controller.setFieldValue('name', 'Beta edited');
    const submitB = controller.submit();
    assert.equal(controller.isSubmitting(), true);

    // Now record A resolves late — must be completely ignored and must NOT overwrite B or unlock B!
    resolvers[0]?.resolve({ status: 'ok', message: 'Saved A' });
    const outcomeA = await submitA;
    assert.deepEqual(outcomeA, { kind: 'stale' });
    assert.equal(controller.isSubmitting(), true);
    assert.equal(controller.getState().recordKey, 'record-b');
    assert.deepEqual(controller.getState().values, { name: 'Beta edited' });
    assert.deepEqual(controller.getState().formStatus, { status: 'pending', message: 'Saving…' });

    // Resolve record B normally.
    resolvers[1]?.resolve({ status: 'ok', message: 'Saved B' });
    const outcomeB = await submitB;
    assert.equal(outcomeB.kind, 'ok');
    assert.equal(controller.isSubmitting(), false);
    assert.deepEqual(controller.getState().values, { name: 'Beta edited' });
    assert.deepEqual(controller.getState().formStatus, { status: 'success', message: 'Saved B' });

    // Late rejection after reset() is also ignored cleanly.
    controller.setFieldValue('name', 'Beta v2');
    const submitReset = controller.submit();
    controller.reset();
    assert.equal(controller.isSubmitting(), false);
    assert.equal(controller.isDirty(), false);

    resolvers[2]?.reject(new Error('Stale network failure'));
    const resetOutcome = await submitReset;
    assert.deepEqual(resetOutcome, { kind: 'stale' });
    assert.equal(controller.getState().formStatus, null);
    assert.deepEqual(controller.getState().values, { name: 'Beta edited' });

    const transactionSource = readFileSync(resolve(REPO_ROOT, 'packages/forms/src/form-transaction.tsx'), 'utf8');
    assert.match(transactionSource, /const submitGeneration = generationRef\.current/);
    assert.match(transactionSource, /submitGeneration !== generationRef\.current/);
  });

  await test('post-submit rebase preserves newer initialValue refreshes and post-submit local edits', async () => {
    type Rec = { readonly name: string; readonly role: string; readonly notes: string };
    let releaseSubmit: ((result: FormSubmitResult<Rec>) => void) | undefined;

    const controller = createFormTransactionController<Rec>({
      recordKey: 'rec-rebase',
      initialValue: { name: 'Alpha', role: 'viewer', notes: 'Initial' },
      onSubmit: () =>
        new Promise<FormSubmitResult<Rec>>((resolveSubmit) => {
          releaseSubmit = resolveSubmit;
        }),
    });

    // Only `name` is dirty when submission begins.
    controller.setFieldValue('name', 'Beta');
    const pendingSubmit = controller.submit();

    // While in flight: (1) server refreshes untouched `role` & `notes`, (2) user edits `notes` locally.
    controller.syncRecord({ name: 'Alpha', role: 'admin', notes: 'Server refreshed' }, 'rec-rebase');
    controller.setFieldValue('notes', 'Post-submit local edit');

    releaseSubmit?.({ status: 'ok', message: 'Saved.' });
    const outcome = await pendingSubmit;
    assert.equal(outcome.kind, 'ok');

    const state = controller.getState();
    assert.equal(state.values.name, 'Beta');
    assert.equal(state.baseline.name, 'Beta');
    assert.equal(state.dirtyFields.has('name'), false);

    assert.equal(state.values.role, 'admin', 'Refreshed untouched field must not revert to stale submitted snapshot');
    assert.equal(state.baseline.role, 'admin');
    assert.equal(state.dirtyFields.has('role'), false);

    assert.equal(state.values.notes, 'Post-submit local edit', 'Post-submit edit must be preserved');
    assert.equal(state.baseline.notes, 'Server refreshed');
    assert.equal(state.dirtyFields.has('notes'), true);
  });

  await test('native HTML5 constraint validation blocks invalid submission and merges with custom validate()', async () => {
    type AccountDraft = { readonly email: string; readonly name: string; readonly role: string | null };
    let submitCalls = 0;

    const registry = new Map<
      keyof AccountDraft,
      {
        readonly checkValidity?: () => boolean;
        readonly validationMessage?: string;
        readonly disabled?: boolean;
        readonly getAttribute?: (name: string) => string | null;
      }
    >([
      ['email', { checkValidity: () => false, validationMessage: 'Please enter an email address.' }],
      ['name', { checkValidity: () => false, validationMessage: 'Please fill out this field.' }],
      ['role', { checkValidity: () => true, getAttribute: (attr) => (attr === 'aria-required' ? 'true' : null) }],
    ]);

    const nativeErrors = collectNativeFieldErrors<AccountDraft>(registry, null, {
      email: 'not-an-email',
      name: '',
      role: null,
    });
    assert.deepEqual(nativeErrors, {
      email: 'Please enter an email address.',
      name: 'Please fill out this field.',
      role: 'This field is required.',
    });

    const controller = createFormTransactionController<AccountDraft>({
      recordKey: 'acct-1',
      initialValue: { email: 'not-an-email', name: '', role: null },
      fieldOrder: () => ['name', 'email', 'role'],
      validateNative: (values) => collectNativeFieldErrors<AccountDraft>(registry, null, values),
      validate: (values) => (values.name.length === 0 ? { name: 'Custom name required.' } : null),
      onSubmit: async () => {
        submitCalls += 1;

        return { status: 'ok' };
      },
    });

    const outcome = await controller.submit();
    assert.equal(submitCalls, 0);
    assert.equal(outcome.kind, 'validation-error');
    assert.equal(outcome.firstInvalidField, 'name');
    assert.deepEqual(outcome.fieldErrors, {
      email: 'Please enter an email address.',
      name: 'Custom name required.',
      role: 'This field is required.',
    });

    const transactionSource = readFileSync(resolve(REPO_ROOT, 'packages/forms/src/form-transaction.tsx'), 'utf8');
    assert.match(transactionSource, /collectNativeFieldErrors<Values>\(fieldRegistryRef\.current, formRef\.current/);
  });

  await test('ConfirmDialog delegates async action lifecycle to @ui-sdk AlertDialog.Close action', () => {
    const confirmSource = readFileSync(resolve(REPO_ROOT, 'packages/overlays/src/confirm-dialog.tsx'), 'utf8');

    assert.doesNotMatch(confirmSource, /@ui-sdk\/react\/button/);
    assert.match(confirmSource, /<AlertDialog\.Popup>[\s\S]*\{\(\{\s*pending:\s*isActionPending\s*\}\)\s*=>/);
    assert.match(confirmSource, /<AlertDialog\.Close[\s\S]*value="confirm"[\s\S]*action=\{handleConfirmAction\}/);
    assert.match(confirmSource, /requireTypedMatch/);
    assert.match(confirmSource, /role="alert"/);
  });

  await test('ComboboxControl composes @ui-sdk/react/async-options with abort, stale suppression, error, and retry', async () => {
    const comboboxSource = readFileSync(resolve(REPO_ROOT, 'packages/forms/src/combobox-control.tsx'), 'utf8');

    assert.match(comboboxSource, /import \{ useAsyncOptions \} from '@ui-sdk\/react\/async-options'/);
    assert.match(comboboxSource, /loadOptions\?: ComboboxLoadOptions<Value>/);
    assert.match(comboboxSource, /status=\{effectiveStatus\}/);
    assert.match(comboboxSource, /status === 'error'/);
    assert.match(comboboxSource, /asyncOptions\.reload\(\)/);

    // Exercise @ui-sdk/core/async-options directly: abort prior load, suppress stale results, surface error, retry.
    const signals: AbortSignal[] = [];
    let shouldFail = true;
    const helper = createAsyncOptions<ComboboxOption<string>>(
      async (query, { signal }) => {
        signals.push(signal);

        if (shouldFail) {
          throw new Error(`Search failed for "${query}"`);
        }

        return [{ value: query, label: `Match ${query}` }];
      },
      { debounce: 0 },
    );

    helper.setQuery('first');
    helper.setQuery('second');
    await new Promise((res) => setTimeout(res, 15));

    assert.equal(helper.getState().status, 'error');
    assert.match(String(helper.getState().error), /Search failed for "second"/);

    shouldFail = false;
    helper.reload();
    await new Promise((res) => setTimeout(res, 15));

    assert.equal(helper.getState().status, 'idle');
    assert.deepEqual(helper.getState().items, [{ value: 'second', label: 'Match second' }]);
    assert.ok(signals.length >= 2);
  });
});
