import * as stylex from '@stylexjs/stylex';
import { Input as SdkInput } from '@ui-sdk/react/input';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { conditions } from '../../foundations/src/constants.stylex.ts';
import {
  actionTargetDensityStyles,
  controlDensityStyles,
  controlStyles,
  singleLineControlDensityStyles,
} from '../../foundations/src/control-styles.ts';
import { colors, controls, radii, spacing, typography } from '../../foundations/src/tokens.stylex.ts';
import { AlertDialog } from './alert-dialog.tsx';

const styles = stylex.create({
  body: { display: 'grid', gap: spacing.md, minWidth: 0 },
  matchField: { display: 'grid', gap: spacing.xs, minWidth: 0 },
  matchLabel: {
    color: colors.ink,
    fontFamily: typography.fontFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
  },
  code: { fontFamily: typography.monoFamily, fontWeight: typography.strongWeight },
  error: {
    paddingBlock: spacing.sm,
    paddingInline: spacing.md,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.danger,
    borderRadius: radii.sm,
    backgroundColor: colors.dangerSoft,
    color: colors.danger,
    fontFamily: typography.fontFamily,
    fontSize: typography.captionSize,
    lineHeight: typography.captionLineHeight,
    overflowWrap: 'anywhere',
  },
  actions: { display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.xs },
  button: {
    'textDecorationLine': 'none',
    'cursor': 'pointer',
    ':is(:disabled, [data-disabled]):not([aria-busy="true"])': { opacity: controls.disabledOpacity, cursor: 'default' },
    ':is([aria-busy="true"])': { cursor: 'progress' },
    ':focus-visible': {
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: 2,
    },
  },
  cancelButton: {
    'backgroundColor': colors.canvas,
    'borderColor': colors.line,
    'color': colors.ink,
    ':hover:not(:disabled, [data-disabled])': { backgroundColor: { [conditions.hoverPointer]: colors.line } },
    ':active:not(:disabled, [data-disabled])': { backgroundColor: colors.line },
  },
  confirmNeutral: {
    'borderColor': colors.ink,
    'backgroundColor': colors.ink,
    'color': colors.inverse,
    ':hover:not(:disabled, [data-disabled])': { backgroundColor: { [conditions.hoverPointer]: colors.inkHover } },
    ':active:not(:disabled, [data-disabled])': { backgroundColor: colors.inkHover },
  },
  confirmDanger: {
    'borderColor': colors.danger,
    'backgroundColor': colors.danger,
    'color': colors.inverse,
    ':hover:not(:disabled, [data-disabled])': { backgroundColor: { [conditions.hoverPointer]: colors.dangerHover } },
    ':active:not(:disabled, [data-disabled])': { backgroundColor: colors.dangerHover },
  },
  input: { borderRadius: radii.sm },
});

export type ConfirmDialogProps = {
  readonly isOpen: boolean;
  readonly onOpenChange: (isOpen: boolean) => void;
  readonly title: string;
  readonly description?: ReactNode;
  readonly confirmLabel: string;
  readonly cancelLabel?: string | undefined;
  readonly tone?: 'neutral' | 'danger' | undefined;
  /** When set, the user must type this exact string to unlock confirmation. */
  readonly requireTypedMatch?: string | undefined;
  readonly isPending?: boolean | undefined;
  /** Inline error message displayed inside the dialog body when confirmation fails. */
  readonly error?: ReactNode;
  readonly onConfirm: () => void | Promise<void>;
};

function isPromiseLike(value: unknown): value is PromiseLike<void> {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  return 'then' in value && typeof value.then === 'function';
}

function formatConfirmError(caught: unknown): string {
  if (caught instanceof Error && caught.message.trim().length > 0) {
    return caught.message;
  }

  if (typeof caught === 'string' && caught.trim().length > 0) {
    return caught;
  }

  return 'Action failed. Please try again.';
}

/**
 * Closed declarative confirmation dialog. Guarantees a clear title, description, cancel escape, optional typed-match
 * safety gate, SDK-backed async `AlertDialog.Close` action handling (pending dismissal lock, screen-reader
 * announcements, and session-scoped completion), and inline error display without compound boilerplate.
 */
export function ConfirmDialog({
  isOpen,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'neutral',
  requireTypedMatch,
  isPending = false,
  error,
  onConfirm,
}: ConfirmDialogProps): ReactNode {
  const [typedValue, setTypedValue] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const sessionRef = useRef(0);
  const lastActionWasAsyncRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      sessionRef.current += 1;
      lastActionWasAsyncRef.current = false;
      setTypedValue('');
      setSubmitError(null);
    }
  }, [isOpen]);

  const isMatchSatisfied = requireTypedMatch === undefined || typedValue === requireTypedMatch;
  const visibleError = error !== undefined && error !== null ? error : submitError;

  function handleConfirmAction(): void | Promise<void> {
    if (isPending || !isMatchSatisfied) {
      lastActionWasAsyncRef.current = false;

      return;
    }

    const actionSession = sessionRef.current;

    setSubmitError(null);

    let result: void | Promise<void>;

    try {
      result = onConfirm();
    } catch (caught: unknown) {
      if (sessionRef.current === actionSession) {
        setSubmitError(formatConfirmError(caught));
      }

      throw caught;
    }

    if (!isPromiseLike(result)) {
      lastActionWasAsyncRef.current = false;
      setTypedValue('');

      return;
    }

    lastActionWasAsyncRef.current = true;

    return Promise.resolve(result).catch((caught: unknown) => {
      if (sessionRef.current === actionSession) {
        setSubmitError(formatConfirmError(caught));
      }

      throw caught;
    });
  }

  return (
    <AlertDialog.Root
      open={isOpen}
      dismissible={!isPending}
      onOpenChange={(nextOpen, details) => {
        if (!nextOpen) {
          if (isPending) {
            details.cancel();

            return;
          }

          if (details.reason === 'action' && !lastActionWasAsyncRef.current) {
            details.cancel();

            return;
          }

          sessionRef.current += 1;
          lastActionWasAsyncRef.current = false;
          setTypedValue('');
          setSubmitError(null);
        }

        onOpenChange(nextOpen);
      }}
    >
      <AlertDialog.Backdrop />
      <AlertDialog.Popup>
        {({ pending: isActionPending }) => {
          const isBusy = isPending || isActionPending;

          return (
            <div {...stylex.props(styles.body)}>
              <AlertDialog.Title>{title}</AlertDialog.Title>
              {description !== undefined && description !== null && description !== '' && (
                <AlertDialog.Description>{description}</AlertDialog.Description>
              )}
              {requireTypedMatch !== undefined && (
                <label {...stylex.props(styles.matchField)}>
                  <span {...stylex.props(styles.matchLabel)}>
                    Type <code {...stylex.props(styles.code)}>{requireTypedMatch}</code> to confirm
                  </span>
                  <SdkInput
                    type="text"
                    value={typedValue}
                    onValueChange={(nextValue) => {
                      setTypedValue(nextValue);
                      setSubmitError(null);
                    }}
                    disabled={isBusy}
                    autoComplete="off"
                    spellCheck={false}
                    {...stylex.props(
                      controlStyles.base,
                      controlStyles.field,
                      controlStyles.singleLineField,
                      controlStyles.textFieldState,
                      controlDensityStyles.standard,
                      singleLineControlDensityStyles.standard,
                      styles.input,
                    )}
                  />
                </label>
              )}
              {visibleError !== null && (
                <div role="alert" {...stylex.props(styles.error)}>
                  {visibleError}
                </div>
              )}
              <div {...stylex.props(styles.actions)}>
                <AlertDialog.Close
                  value="cancel"
                  type="button"
                  disabled={isPending}
                  {...stylex.props(
                    controlStyles.base,
                    controlStyles.button,
                    controlDensityStyles.standard,
                    actionTargetDensityStyles.standard,
                    styles.button,
                    styles.cancelButton,
                  )}
                >
                  {cancelLabel}
                </AlertDialog.Close>
                <AlertDialog.Close
                  value="confirm"
                  type="button"
                  disabled={!isMatchSatisfied}
                  {...(isPending && { 'aria-disabled': 'true', 'aria-busy': 'true', 'data-pending': '' })}
                  data-agent-confirm={tone === 'danger' ? title : undefined}
                  action={handleConfirmAction}
                  {...stylex.props(
                    controlStyles.base,
                    controlStyles.button,
                    controlDensityStyles.standard,
                    actionTargetDensityStyles.standard,
                    styles.button,
                    tone === 'danger' ? styles.confirmDanger : styles.confirmNeutral,
                  )}
                >
                  {confirmLabel}
                </AlertDialog.Close>
              </div>
            </div>
          );
        }}
      </AlertDialog.Popup>
    </AlertDialog.Root>
  );
}
