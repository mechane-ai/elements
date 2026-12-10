import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';
import type {
  Action,
  ButtonProps,
  IconButtonProps,
  LocalAction,
  MutateAction,
  MutationButtonProps,
  SyncVoid,
  UseMutationActionOptions,
} from '../packages/core/src/index.ts';
import type {
  AsyncRegionReadState,
  ReadFailureKind,
  ReadState,
  ReadViewProps,
} from '../packages/feedback/src/index.ts';
import { createSurface, isSurface, resolveSurfaceRecord } from '../packages/foundations/src/surface-descriptor.ts';
import type { Surface, SurfaceBleed, SurfaceDescriptor } from '../packages/foundations/src/surface-descriptor.ts';

const REPO_ROOT = resolve(import.meta.dirname, '..');

// Compile-time checks: SyncVoid accepts sync handlers and rejects Promise-returning handlers.
declare function voidEffect(): void;
const validSyncHandler: () => SyncVoid = () => {
  const count = 1;
  void count;
};
const validSyncCallHandler: () => SyncVoid = () => voidEffect();
const validUndefinedHandler: () => SyncVoid = () => undefined;

const validLocalAction: LocalAction<'Export CSV'> = { kind: 'local', label: 'Export CSV', onAction: validSyncHandler };

const validLocalActionCall: LocalAction<'Toggle'> = { kind: 'local', label: 'Toggle', onAction: validSyncCallHandler };

const validLocalActionUndefined: LocalAction<'Reset'> = {
  kind: 'local',
  label: 'Reset',
  onAction: validUndefinedHandler,
};

const invalidAsyncLocalAction: LocalAction<'Export CSV'> = {
  kind: 'local',
  label: 'Export CSV',
  // @ts-expect-error SyncVoid rejects async functions returning Promise<void>
  onAction: async () => {
    await Promise.resolve();
  },
};

const invalidPromiseLocalAction: LocalAction<'Export CSV'> = {
  kind: 'local',
  label: 'Export CSV',
  // @ts-expect-error SyncVoid rejects functions returning a Promise
  onAction: () => Promise.resolve(),
};

// Compile-time checks: consequence: 'destructive' requires confirm on MutateAction, MutationButtonProps, and UseMutationActionOptions.
const validDestructiveMutateAction: MutateAction<'Delete run'> = {
  kind: 'mutate',
  label: 'Delete run',
  onRun: async () => {},
  consequence: 'destructive',
  confirm: { title: 'Delete run?', description: 'This cannot be undone.' },
};

// @ts-expect-error consequence: 'destructive' requires confirm
const invalidDestructiveMutateAction: MutateAction<'Delete run'> = {
  kind: 'mutate',
  label: 'Delete run',
  onRun: async () => {},
  consequence: 'destructive',
};

const validDefaultMutationButton: MutationButtonProps<'Archive'> = { label: 'Archive', onRun: async () => {} };

const validDestructiveMutationButton: MutationButtonProps<'Delete'> = {
  label: 'Delete',
  onRun: async () => {},
  consequence: 'destructive',
  confirm: { title: 'Delete item?' },
};

// @ts-expect-error MutationButton with consequence: 'destructive' requires confirm
const invalidDestructiveMutationButton: MutationButtonProps<'Delete'> = {
  label: 'Delete',
  onRun: async () => {},
  consequence: 'destructive',
};

// @ts-expect-error useMutationAction with consequence: 'destructive' requires confirm
const invalidDestructiveHookOptions: UseMutationActionOptions = { onRun: async () => {}, consequence: 'destructive' };

// Compile-time checks: public safe Button, IconButton, and MutationButton forbid style, className, and render.
const invalidButtonStyle: ButtonProps = {
  // @ts-expect-error Button forbids inline style override
  style: { color: 'red' },
};

const invalidButtonClassName: ButtonProps = {
  // @ts-expect-error Button forbids className override
  className: 'custom-btn',
};

const invalidButtonRender: ButtonProps = {
  // @ts-expect-error Button forbids render prop override
  render: null,
};

const invalidIconButtonProps: IconButtonProps = {
  'aria-label': 'Close',
  // @ts-expect-error IconButton forbids className override
  'className': 'custom-icon-btn',
};

const invalidMutationButtonStyle: MutationButtonProps<'Save'> = {
  label: 'Save',
  onRun: async () => {},
  // @ts-expect-error MutationButton forbids style override
  style: { margin: 4 },
};

const invalidMutationButtonClassName: MutationButtonProps<'Save'> = {
  label: 'Save',
  onRun: async () => {},
  // @ts-expect-error MutationButton forbids className override
  className: 'custom-mutation',
};

const invalidMutationButtonRender: MutationButtonProps<'Save'> = {
  label: 'Save',
  onRun: async () => {},
  // @ts-expect-error MutationButton forbids render override
  render: null,
};

export type Stage2ATypeContracts = readonly [
  typeof validLocalAction,
  typeof validLocalActionCall,
  typeof validLocalActionUndefined,
  typeof invalidAsyncLocalAction,
  typeof invalidPromiseLocalAction,
  typeof validDestructiveMutateAction,
  typeof invalidDestructiveMutateAction,
  typeof validDefaultMutationButton,
  typeof validDestructiveMutationButton,
  typeof invalidDestructiveMutationButton,
  typeof invalidDestructiveHookOptions,
  typeof invalidButtonStyle,
  typeof invalidButtonClassName,
  typeof invalidButtonRender,
  typeof invalidIconButtonProps,
  typeof invalidMutationButtonStyle,
  typeof invalidMutationButtonClassName,
  typeof invalidMutationButtonRender,
  Action,
  ReadState<number>,
  ReadViewProps<number>,
  ReadFailureKind,
  AsyncRegionReadState,
  Surface,
  SurfaceBleed,
  SurfaceDescriptor,
];

await describe('Stage 2A foundation contracts and ReadView hardening', async () => {
  await test('createSurface produces an opaque, frozen WeakMap-backed descriptor verified by isSurface', () => {
    const descriptor = createSurface({
      kind: 'collection',
      bleed: 'full',
      title: 'Runs',
      render: () => 'table-node',
      renderPlaceholder: () => 'table-placeholder',
    });

    assert.equal(isSurface(descriptor), true);
    assert.equal(Object.isFrozen(descriptor), true);
    assert.deepEqual(Object.keys(descriptor), [], 'Opaque surface descriptor must expose no public properties');

    const record = resolveSurfaceRecord(descriptor);

    assert.equal(record.kind, 'collection');
    assert.equal(record.bleed, 'full');
    assert.equal(record.title, 'Runs');
    assert.equal(record.render(undefined, { surfaceId: 's-1', owner: 'page', isTabSoleSurface: false }), 'table-node');
    assert.equal(
      record.renderPlaceholder({ surfaceId: 's-1', owner: 'page', isTabSoleSurface: false }),
      'table-placeholder',
    );

    assert.equal(isSurface(null), false);
    assert.equal(isSurface(undefined), false);
    assert.equal(isSurface('plain'), false);
    assert.equal(
      isSurface({ kind: 'collection', bleed: 'full', node: 'forged' }),
      false,
      'Plain objects not registered in the internal WeakMap must be rejected',
    );
    assert.throws(() => resolveSurfaceRecord({} as never), TypeError);
  });

  await test('ReadView keeps a single content branch, guards resourceKey mismatch, and emits explicit read-state markers', () => {
    const readViewSource = readFileSync(resolve(REPO_ROOT, 'packages/feedback/src/read-view.tsx'), 'utf8');
    const asyncRegionSource = readFileSync(resolve(REPO_ROOT, 'packages/feedback/src/async-region.tsx'), 'utf8');

    // Resource key mismatch falls back to pending cold placeholder
    assert.match(
      readViewSource,
      /resourceKey !== undefined && read\.resourceKey !== undefined && read\.resourceKey !== resourceKey/,
    );
    // Single stable content slot across ready -> refreshing -> refresh-failed -> ready (no conditional wrapper branch)
    assert.doesNotMatch(readViewSource, /if \(read\.status === 'failed'\)/);
    assert.match(readViewSource, /styles\.contentSlot/);
    assert.match(readViewSource, /staleFailure !== null \?/);
    // Explicit failure kinds suppress Retry on non-retryable terminal states
    assert.match(
      readViewSource,
      /export type ReadFailureKind = 'retryable' \| 'forbidden' \| 'not-found' \| 'unavailable'/,
    );
    assert.match(readViewSource, /!isRetryable \|\| effectiveRead\.onRetry === undefined/);
    // Explicit read-state and resource-key DOM markers on AsyncRegion
    assert.match(asyncRegionSource, /data-mechane-read-state=\{resolvedReadState\}/);
    assert.match(asyncRegionSource, /'data-mechane-resource-key': props\.resourceKey/);
  });

  await test('Toaster shares ToasterMountedContext and deduplicates default mounts', () => {
    const toasterContextSource = readFileSync(
      resolve(REPO_ROOT, 'packages/foundations/src/toaster-context.tsx'),
      'utf8',
    );
    const toastSource = readFileSync(resolve(REPO_ROOT, 'packages/feedback/src/toast.tsx'), 'utf8');

    assert.match(toasterContextSource, /export const ToasterMountedContext = createContext<boolean>\(false\)/);
    assert.match(toasterContextSource, /export function useIsToasterMounted\(\): boolean/);
    assert.match(toasterContextSource, /export function useDefaultToasterOwnership/);
    assert.match(toastSource, /useIsToasterMounted\(\)/);
    assert.match(toastSource, /useDefaultToasterOwnership/);
  });
});
