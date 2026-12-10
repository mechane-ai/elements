import * as stylex from '@stylexjs/stylex';
import { useAsyncOptions } from '@ui-sdk/react/async-options';
import type { AsyncOptionsStatus } from '@ui-sdk/react/async-options';
import type { ComboboxProps } from '@ui-sdk/react/combobox';
import { useEffect, useRef } from 'react';
import type { ReactNode, Ref } from 'react';
import { Button } from '../../core/src/index.ts';
import type { ControlDensity } from '../../foundations/src/control-density.ts';
import type { PlacementStyle } from '../../foundations/src/style-composition.ts';
import { colors, spacing } from '../../foundations/src/tokens.stylex.ts';
import { Combobox } from './combobox.tsx';
import { isComboboxValueSelectable, resolveComboboxLabel } from './form-transaction-model.ts';
import type { ComboboxOption } from './form-transaction-model.ts';
import { Field } from './forms.tsx';
import type { SingleSelectionOf } from './selection-state.ts';

export type { ComboboxOption };

export type ComboboxLoadOptions<Value extends string = string> = (
  query: string,
  signal: AbortSignal,
) => Promise<ReadonlyArray<ComboboxOption<Value>>>;

const styles = stylex.create({
  statusError: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    color: colors.danger,
  },
});

function formatLoadOptionsError(caught: unknown, fallback: string): string {
  if (caught instanceof Error && caught.message.trim().length > 0) {
    return caught.message;
  }

  if (typeof caught === 'string' && caught.trim().length > 0) {
    return caught;
  }

  return fallback;
}

type ComboboxValueChange<Value extends string> = NonNullable<SingleSelectionOf<ComboboxProps<Value>>['onValueChange']>;
type ComboboxQueryChange<Value extends string> = NonNullable<ComboboxProps<Value>['onQueryChange']>;

type ComboboxControlValueProps<Value extends string> = { readonly value: Value | null } & (
  | { readonly readOnly?: false; readonly onValueChange: ComboboxValueChange<Value> }
  | { readonly readOnly: true; readonly onValueChange?: never }
);

export type ComboboxControlProps<Value extends string = string> = ComboboxControlValueProps<Value> & {
  readonly label: string;
  readonly items?: ReadonlyArray<ComboboxOption<Value>> | undefined;
  /** Async remote option loader composed with `@ui-sdk/react/async-options` (debounce, abort, IME, retry). */
  readonly loadOptions?: ComboboxLoadOptions<Value> | undefined;
  readonly debounceMs?: number | undefined;
  readonly minQueryLength?: number | undefined;
  readonly loadImmediately?: boolean | undefined;
  readonly placeholder?: string | undefined;
  readonly emptyLabel?: string | undefined;
  readonly loadingLabel?: string | undefined;
  readonly errorLabel?: string | undefined;
  readonly retryLabel?: string | undefined;
  readonly isLoading?: boolean | undefined;
  readonly isDisabled?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly error?: string | undefined;
  readonly hint?: string | undefined;
  readonly query?: string | undefined;
  readonly defaultQuery?: string | undefined;
  readonly onQueryChange?: ComboboxQueryChange<Value> | undefined;
  readonly filter?: ComboboxProps<Value>['filter'] | undefined;
  readonly isClearable?: boolean | undefined;
  readonly density?: ControlDensity | undefined;
  readonly align?: 'start' | 'end' | undefined;
  readonly id?: string | undefined;
  readonly name?: string | undefined;
  readonly form?: string | undefined;
  readonly required?: boolean | undefined;
  readonly ref?: Ref<HTMLInputElement> | undefined;
  readonly xstyle?: PlacementStyle | undefined;
  readonly style?: never;
  readonly className?: never;
  readonly render?: never;
};

const EMPTY_OPTIONS: ReadonlyArray<never> = [];

/**
 * Closed declarative searchable combobox control built on `@ui-sdk/react/combobox`, `@ui-sdk/react/async-options`,
 * and `Field`. Supports local filtering by default, controlled remote search via `onQueryChange` + `isLoading`, or
 * turnkey async search via `loadOptions` with debounce, abort signals, stale-result suppression, IME handling, and retry.
 */
export function ComboboxControl<Value extends string = string>({
  label,
  items,
  loadOptions,
  debounceMs,
  minQueryLength,
  loadImmediately,
  value,
  readOnly,
  onValueChange,
  placeholder,
  emptyLabel = 'No matching options.',
  loadingLabel = 'Searching…',
  errorLabel,
  retryLabel = 'Retry',
  isLoading = false,
  isDisabled = false,
  disabled = false,
  error,
  hint,
  query,
  defaultQuery,
  onQueryChange,
  filter,
  isClearable,
  density = 'standard',
  align = 'start',
  id,
  name,
  form,
  required = false,
  ref,
  xstyle,
}: ComboboxControlProps<Value>): ReactNode {
  const knownLabelsRef = useRef<Map<Value, string>>(new Map());
  const loadOptionsRef = useRef(loadOptions);
  loadOptionsRef.current = loadOptions;

  const isAsyncRemote = loadOptions !== undefined;
  const shouldLoadImmediately = isAsyncRemote && (loadImmediately ?? items === undefined);
  const hasAsyncRequestedRef = useRef(shouldLoadImmediately);

  const asyncOptions = useAsyncOptions<ComboboxOption<Value>>(
    async (nextQuery, { signal }) => {
      const loader = loadOptionsRef.current;

      if (loader === undefined) {
        return [];
      }

      const loaded = await loader(nextQuery, signal);

      return [...loaded];
    },
    {
      ...(debounceMs !== undefined && { debounce: debounceMs }),
      ...(minQueryLength !== undefined && { minLength: minQueryLength }),
      query: query ?? defaultQuery ?? '',
      immediate: shouldLoadImmediately,
    },
  );

  useEffect(() => {
    if (isAsyncRemote && query !== undefined && query !== asyncOptions.query) {
      hasAsyncRequestedRef.current = true;
      asyncOptions.setQuery(query);
    }
  }, [asyncOptions, isAsyncRemote, query]);

  const staticItems = items ?? (EMPTY_OPTIONS as ReadonlyArray<ComboboxOption<Value>>);
  const activeItems =
    isAsyncRemote && (hasAsyncRequestedRef.current || asyncOptions.items.length > 0 || asyncOptions.status !== 'idle')
      ? asyncOptions.items
      : staticItems;

  for (const item of staticItems) {
    knownLabelsRef.current.set(item.value, item.label);
  }

  for (const item of activeItems) {
    knownLabelsRef.current.set(item.value, item.label);
  }

  const effectiveDisabled = isDisabled || disabled;
  const hasError = error !== undefined && error.trim().length > 0;
  const effectiveFilter = filter ?? (isAsyncRemote || onQueryChange !== undefined ? false : 'contains');
  const canClear = (isClearable ?? !required) && !effectiveDisabled && readOnly !== true;
  const effectiveStatus: AsyncOptionsStatus = isLoading ? 'loading' : isAsyncRemote ? asyncOptions.status : 'idle';

  const handleValueChange: ComboboxValueChange<Value> = (nextValue, details) => {
    if (!isComboboxValueSelectable(activeItems, nextValue)) {
      details.cancel();

      return;
    }

    onValueChange?.(nextValue, details);
  };

  const handleQueryChange: ComboboxQueryChange<Value> = (nextQuery, details) => {
    if (isAsyncRemote) {
      hasAsyncRequestedRef.current = true;
      asyncOptions.setQuery(nextQuery, details);
    }

    onQueryChange?.(nextQuery, details);
  };

  const valueProps: ComboboxControlValueProps<Value> =
    readOnly === true ? { value, readOnly: true } : { value, onValueChange: handleValueChange };

  const queryProps =
    query !== undefined
      ? { query, onQueryChange: handleQueryChange }
      : {
          ...(defaultQuery !== undefined && { defaultQuery }),
          ...((isAsyncRemote || onQueryChange !== undefined) && { onQueryChange: handleQueryChange }),
        };

  return (
    <Field.Root
      {...(name !== undefined && { name })}
      disabled={effectiveDisabled}
      invalid={hasError}
      {...(xstyle !== undefined && { xstyle })}
    >
      <Field.Label>{label}</Field.Label>
      <Combobox.Root<Value>
        {...valueProps}
        {...queryProps}
        density={density}
        disabled={effectiveDisabled}
        required={required}
        filter={effectiveFilter}
        status={effectiveStatus}
        itemToLabel={(itemValue) => resolveComboboxLabel(itemValue, activeItems, knownLabelsRef.current)}
        {...(name !== undefined && { name })}
        {...(form !== undefined && { form })}
      >
        <Combobox.InputGroup>
          <Combobox.Input
            {...(ref !== undefined && { ref })}
            {...(id !== undefined && { id })}
            {...(placeholder !== undefined && { placeholder })}
          />
          {canClear && <Combobox.Clear />}
          <Combobox.Trigger />
        </Combobox.InputGroup>
        <Combobox.Popup align={align}>
          <Combobox.Status>
            {({ loading, status }) => {
              if (loading) {
                return loadingLabel;
              }

              if (status === 'error') {
                const message = errorLabel ?? formatLoadOptionsError(asyncOptions.error, 'Could not load options.');

                return (
                  <span role="alert" {...stylex.props(styles.statusError)}>
                    <span>{message}</span>
                    {isAsyncRemote && (
                      <Button
                        type="button"
                        variant="outline"
                        density="compact"
                        onMouseDown={(event) => {
                          event.preventDefault();
                        }}
                        onClick={() => {
                          hasAsyncRequestedRef.current = true;
                          asyncOptions.reload();
                        }}
                      >
                        {retryLabel}
                      </Button>
                    )}
                  </span>
                );
              }

              return null;
            }}
          </Combobox.Status>
          <Combobox.Empty>{emptyLabel}</Combobox.Empty>
          <Combobox.List>
            {activeItems.map((item) => (
              <Combobox.Item
                key={item.value}
                value={item.value}
                label={item.label}
                {...(item.disabled !== undefined && { disabled: item.disabled })}
                {...(item.keywords !== undefined && { keywords: [...item.keywords] })}
              >
                <Combobox.ItemIndicator />
                {item.label}
              </Combobox.Item>
            ))}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
      {hint !== undefined && hint.trim().length > 0 && <Field.Description>{hint}</Field.Description>}
      {hasError && <Field.Error match>{error}</Field.Error>}
    </Field.Root>
  );
}
