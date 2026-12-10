import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import {
  createFormTransactionController,
  DEFAULT_DISCARD_TITLE,
  isComboboxValueSelectable,
  resolveComboboxLabel,
  resolveFormDialogDismissal,
} from '../packages/forms/src/form-transaction-model.ts';
import type {
  CheckboxRootProps,
  ComboboxControlProps,
  ComboboxOption,
  FormContextValue,
  FormDialogProps,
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
  FormContextValue<ProjectDraft>,
  FormSurfaceProps<ProjectDraft>,
  FormSubmitResult<ProjectDraft>,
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
});
