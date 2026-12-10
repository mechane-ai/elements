import * as stylex from '@stylexjs/stylex';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ActionConfirmation, ActionConsequence, MutationConsequenceProps } from '../../foundations/src/action.ts';
import type { ControlDensity } from '../../foundations/src/control-density.ts';
import type { NonRefreshLabel } from '../../foundations/src/labels.ts';
import { toast } from '../../foundations/src/notifications.ts';
import { spacing } from '../../foundations/src/tokens.stylex.ts';
import { ConfirmDialog } from '../../overlays/src/confirm-dialog.tsx';
import { Button } from './actions.tsx';

export type { ActionConfirmation, ActionConsequence, MutationConsequenceProps };

const styles = stylex.create({
  content: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs, minWidth: 0 },
});

export type UseMutationActionOptions = {
  readonly onRun: () => Promise<void>;
  readonly successToast?: string | undefined;
  readonly errorTitle?: string | undefined;
  /** Suppresses error toast notifications (for example when errors render inline inside a confirmation dialog). */
  readonly suppressErrorToast?: boolean | undefined;
} & MutationConsequenceProps;

export type MutationActionState = {
  readonly isPending: boolean;
  readonly error: string | null;
  readonly consequence: ActionConsequence;
  readonly confirm: ActionConfirmation | undefined;
  readonly run: () => Promise<boolean>;
  readonly clearError: () => void;
};

export type MutationButtonConfirm = ActionConfirmation;

export type MutationButtonProps<Label extends string = string> = {
  readonly 'label': Label & NonRefreshLabel<Label>;
  readonly 'onRun': () => Promise<void>;
  readonly 'variant'?: 'solid' | 'outline' | 'ghost' | undefined;
  readonly 'tone'?: 'default' | 'negative' | undefined;
  readonly 'density'?: ControlDensity | undefined;
  readonly 'icon'?: ReactNode;
  readonly 'disabled'?: boolean | undefined;
  readonly 'successToast'?: string | undefined;
  readonly 'errorTitle'?: string | undefined;
  readonly 'data-mechane-page-action'?: string | undefined;
  readonly 'style'?: never;
  readonly 'className'?: never;
  readonly 'render'?: never;
} & MutationConsequenceProps;

function formatMutationError(caught: unknown): string {
  if (caught instanceof Error && caught.message.trim().length > 0) {
    return caught.message;
  }

  if (typeof caught === 'string' && caught.trim().length > 0) {
    return caught;
  }

  return 'Could not complete this action. Please try again.';
}

/**
 * Symmetric client-side write hook pairing pending state, synchronous double-submit lock, error capture, and
 * success/error toast notifications.
 */
export function useMutationAction({
  onRun,
  consequence = 'default',
  confirm,
  successToast,
  errorTitle = 'Action failed',
  suppressErrorToast = false,
}: UseMutationActionOptions): MutationActionState {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingRef = useRef(false);
  const isMountedRef = useRef(true);
  const onRunRef = useRef(onRun);

  onRunRef.current = onRun;

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const run = useCallback(async (): Promise<boolean> => {
    if (pendingRef.current) {
      return false;
    }

    pendingRef.current = true;
    setIsPending(true);
    setError(null);

    try {
      await onRunRef.current();

      if (successToast !== undefined && successToast.trim().length > 0) {
        toast.success({ title: successToast });
      }

      return true;
    } catch (caught: unknown) {
      const message = formatMutationError(caught);

      if (isMountedRef.current) {
        setError(message);
      }

      if (!suppressErrorToast) {
        toast.error({ title: errorTitle, description: message });
      }

      return false;
    } finally {
      pendingRef.current = false;

      if (isMountedRef.current) {
        setIsPending(false);
      }
    }
  }, [errorTitle, successToast, suppressErrorToast]);

  return { isPending, error, consequence, confirm, run, clearError };
}

/**
 * Symmetric write button with built-in pending state, double-submit lock, optional `ConfirmDialog` (required when
 * `consequence="destructive"`, displaying caught errors inline), error toast on unconfirmed failures, and success toast
 * on completion.
 */
export function MutationButton<Label extends string = string>({
  label,
  onRun,
  variant = 'outline',
  tone,
  consequence = 'default',
  density = 'standard',
  icon,
  disabled = false,
  confirm,
  successToast,
  errorTitle,
  'data-mechane-page-action': pageActionAttr,
}: MutationButtonProps<Label>): ReactNode {
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const mutationOptions: UseMutationActionOptions =
    consequence === 'destructive'
      ? {
          onRun,
          consequence: 'destructive',
          confirm: confirm as ActionConfirmation,
          successToast,
          errorTitle,
          suppressErrorToast: true,
        }
      : { onRun, consequence: 'default', confirm, successToast, errorTitle, suppressErrorToast: confirm !== undefined };

  const mutation = useMutationAction(mutationOptions);

  const isDestructive = consequence === 'destructive';
  const effectiveTone = tone ?? (isDestructive ? 'negative' : 'default');
  const buttonTone = effectiveTone === 'negative' ? 'danger' : 'neutral';
  const confirmTone =
    (confirm?.tone ?? (isDestructive ? 'negative' : effectiveTone)) === 'negative' ? 'danger' : 'neutral';

  return (
    <>
      <Button
        type="button"
        variant={variant}
        tone={buttonTone}
        density={density}
        disabled={disabled}
        isPending={mutation.isPending}
        {...(pageActionAttr !== undefined && { 'data-mechane-page-action': pageActionAttr })}
        onClick={() => {
          if (confirm !== undefined) {
            mutation.clearError();
            setIsConfirmOpen(true);

            return;
          }

          void mutation.run();
        }}
      >
        {icon !== undefined && icon !== null ? (
          <span {...stylex.props(styles.content)}>
            {icon}
            <span>{label}</span>
          </span>
        ) : (
          label
        )}
      </Button>
      {confirm !== undefined && (
        <ConfirmDialog
          isOpen={isConfirmOpen}
          onOpenChange={(nextOpen) => {
            if (!nextOpen && mutation.isPending) {
              return;
            }

            if (!nextOpen) {
              mutation.clearError();
            }

            setIsConfirmOpen(nextOpen);
          }}
          title={confirm.title}
          {...(confirm.description !== undefined && { description: confirm.description })}
          confirmLabel={confirm.confirmLabel ?? label}
          tone={confirmTone}
          {...(confirm.requireTypedMatch !== undefined && { requireTypedMatch: confirm.requireTypedMatch })}
          isPending={mutation.isPending}
          {...(mutation.error !== null && { error: mutation.error })}
          onConfirm={() => {
            void mutation.run().then((succeeded) => {
              if (succeeded && isMountedRef.current) {
                setIsConfirmOpen(false);
              }
            });
          }}
        />
      )}
    </>
  );
}
