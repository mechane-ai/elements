import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Button, MutationButton, useMutationAction } from '../../core/src/index.ts';
import { headerStyles } from '../../foundations/src/header-styles.ts';
import { colors, spacing, typography } from '../../foundations/src/tokens.stylex.ts';
import { ConfirmDialog } from '../../overlays/src/index.ts';
import { createSelectionSnapshot, stageBulkAction } from './selection.ts';
import type { CollectionBulkAction, SelectionScope, StagedBulkAction } from './selection.ts';

const styles = stylex.create({
  bar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
    color: colors.ink,
    fontFamily: typography.fontFamily,
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
    minWidth: 0,
  },
  summary: { display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, minWidth: 0 },
  count: { fontWeight: typography.mediumWeight, fontVariantNumeric: 'tabular-nums' },
  actions: {
    display: 'inline-flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
    minWidth: 0,
    marginInlineStart: 'auto',
  },
  actionContent: { display: 'inline-flex', alignItems: 'center', gap: spacing.xs, minWidth: 0 },
});

export type BulkSelectionBarProps = {
  readonly selectedIds: ReadonlySet<string>;
  readonly scope: SelectionScope;
  readonly totalMatchingCount?: number | undefined;
  readonly onScopeChange?: ((scope: SelectionScope) => void) | undefined;
  readonly onClearSelection: () => void;
  readonly bulkActions?: ReadonlyArray<CollectionBulkAction> | undefined;
};

function ConfirmedBulkActionButton({
  action,
  selectedIds,
  scope,
  totalMatchingCount,
  onClearSelection,
}: {
  readonly action: CollectionBulkAction;
  readonly selectedIds: ReadonlySet<string>;
  readonly scope: SelectionScope;
  readonly totalMatchingCount?: number | undefined;
  readonly onClearSelection: () => void;
}): ReactNode {
  const [staged, setStaged] = useState<StagedBulkAction | null>(null);
  const stagedRef = useRef<StagedBulkAction | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const isDestructive = action.consequence === 'destructive';
  const effectiveTone = action.tone ?? (isDestructive ? 'negative' : 'default');
  const buttonTone = effectiveTone === 'negative' ? 'danger' : 'neutral';

  const mutation = useMutationAction({
    onRun: async () => {
      const captured = stagedRef.current;

      if (captured === null) {
        return;
      }

      await captured.execute();

      if (action.clearOnSuccess !== false) {
        onClearSelection();
      }
    },
    consequence: 'default',
    successToast: action.successToast,
    errorTitle: action.errorTitle,
    suppressErrorToast: true,
  });

  const confirmation = staged?.confirmation;
  const confirmTone =
    (confirmation?.tone ?? (isDestructive ? 'negative' : effectiveTone)) === 'negative' ? 'danger' : 'neutral';

  return (
    <>
      <Button
        type="button"
        variant={action.variant ?? 'outline'}
        tone={buttonTone}
        density="compact"
        disabled={action.isDisabled === true}
        isPending={mutation.isPending}
        data-mechane-bulk-action={action.id}
        onClick={() => {
          const captured = stageBulkAction({ action, selectedIds, scope, totalMatchingCount });

          stagedRef.current = captured;
          mutation.clearError();
          setStaged(captured);
        }}
      >
        {action.icon !== undefined && action.icon !== null ? (
          <span {...stylex.props(styles.actionContent)}>
            {action.icon}
            <span>{action.label}</span>
          </span>
        ) : (
          action.label
        )}
      </Button>
      {confirmation !== undefined && (
        <ConfirmDialog
          isOpen={staged !== null}
          onOpenChange={(nextOpen) => {
            if (!nextOpen && mutation.isPending) {
              return;
            }

            if (!nextOpen) {
              mutation.clearError();
              stagedRef.current = null;
              setStaged(null);
            }
          }}
          title={confirmation.title}
          {...(confirmation.description !== undefined && { description: confirmation.description })}
          confirmLabel={confirmation.confirmLabel ?? action.label}
          tone={confirmTone}
          {...(confirmation.requireTypedMatch !== undefined && { requireTypedMatch: confirmation.requireTypedMatch })}
          isPending={mutation.isPending}
          {...(mutation.error !== null && { error: mutation.error })}
          onConfirm={() => {
            void mutation.run().then((succeeded) => {
              if (succeeded && isMountedRef.current) {
                stagedRef.current = null;
                setStaged(null);
              }
            });
          }}
        />
      )}
    </>
  );
}

function BulkActionItem({
  action,
  selectedIds,
  scope,
  totalMatchingCount,
  onClearSelection,
}: {
  readonly action: CollectionBulkAction;
  readonly selectedIds: ReadonlySet<string>;
  readonly scope: SelectionScope;
  readonly totalMatchingCount?: number | undefined;
  readonly onClearSelection: () => void;
}): ReactNode {
  if (action.confirm !== undefined) {
    return (
      <ConfirmedBulkActionButton
        action={action}
        selectedIds={selectedIds}
        scope={scope}
        totalMatchingCount={totalMatchingCount}
        onClearSelection={onClearSelection}
      />
    );
  }

  return (
    <MutationButton
      label={action.label}
      density="compact"
      {...(action.variant !== undefined && { variant: action.variant })}
      {...(action.tone !== undefined && { tone: action.tone })}
      {...(action.icon !== undefined && { icon: action.icon })}
      {...(action.isDisabled !== undefined && { disabled: action.isDisabled })}
      {...(action.successToast !== undefined && { successToast: action.successToast })}
      {...(action.errorTitle !== undefined && { errorTitle: action.errorTitle })}
      onRun={async () => {
        const snapshot = createSelectionSnapshot({ selectedIds, scope, totalMatchingCount });

        await action.onRun(snapshot);

        if (action.clearOnSuccess !== false) {
          onClearSelection();
        }
      }}
    />
  );
}

/**
 * Scoped bulk selection bar showing the active count, optional page vs all-matching scope switch, `"Clear selection"`,
 * and bulk actions executing against an immutable snapshot captured on action trigger / confirmation open.
 */
export function BulkSelectionBar({
  selectedIds,
  scope,
  totalMatchingCount,
  onScopeChange,
  onClearSelection,
  bulkActions,
}: BulkSelectionBarProps): ReactNode {
  if (selectedIds.size === 0) {
    return null;
  }

  const effectiveCount =
    scope === 'all-matching' && totalMatchingCount !== undefined ? totalMatchingCount : selectedIds.size;
  const canToggleAllMatching =
    onScopeChange !== undefined && totalMatchingCount !== undefined && totalMatchingCount > selectedIds.size;
  const summaryLabel =
    scope === 'all-matching' && totalMatchingCount !== undefined
      ? `All ${effectiveCount} matching selected`
      : `${effectiveCount} selected`;

  return (
    <div
      role="region"
      aria-label="Selection actions"
      data-mechane-selection-bar=""
      data-mechane-selection-scope={scope}
      {...stylex.props(headerStyles.row, headerStyles.blockEnd, styles.bar)}
    >
      <div {...stylex.props(styles.summary)}>
        <span {...stylex.props(styles.count)}>{summaryLabel}</span>
        {canToggleAllMatching && scope === 'page' && (
          <Button type="button" variant="ghost" density="compact" onClick={() => onScopeChange('all-matching')}>
            Select all {totalMatchingCount} matching
          </Button>
        )}
        {canToggleAllMatching && scope === 'all-matching' && (
          <Button type="button" variant="ghost" density="compact" onClick={() => onScopeChange('page')}>
            Select this page
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          density="compact"
          data-mechane-clear-selection=""
          onClick={onClearSelection}
        >
          Clear selection
        </Button>
      </div>
      {bulkActions !== undefined && bulkActions.length > 0 && (
        <div {...stylex.props(styles.actions)}>
          {bulkActions.map((action) => (
            <BulkActionItem
              key={action.id}
              action={action}
              selectedIds={selectedIds}
              scope={scope}
              totalMatchingCount={totalMatchingCount}
              onClearSelection={onClearSelection}
            />
          ))}
        </div>
      )}
    </div>
  );
}
