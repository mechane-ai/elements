import type { ComboboxProps } from '@ui-sdk/react/combobox';
import { useRef } from 'react';
import type { ReactNode, Ref } from 'react';
import type { ControlDensity } from '../../foundations/src/control-density.ts';
import type { PlacementStyle } from '../../foundations/src/style-composition.ts';
import { Combobox } from './combobox.tsx';
import { isComboboxValueSelectable, resolveComboboxLabel } from './form-transaction-model.ts';
import type { ComboboxOption } from './form-transaction-model.ts';
import { Field } from './forms.tsx';
import type { SingleSelectionOf } from './selection-state.ts';

export type { ComboboxOption };

type ComboboxValueChange<Value extends string> = NonNullable<SingleSelectionOf<ComboboxProps<Value>>['onValueChange']>;
type ComboboxQueryChange<Value extends string> = NonNullable<ComboboxProps<Value>['onQueryChange']>;

type ComboboxControlValueProps<Value extends string> = { readonly value: Value | null } & (
  | { readonly readOnly?: false; readonly onValueChange: ComboboxValueChange<Value> }
  | { readonly readOnly: true; readonly onValueChange?: never }
);

export type ComboboxControlProps<Value extends string = string> = ComboboxControlValueProps<Value> & {
  readonly label: string;
  readonly items: ReadonlyArray<ComboboxOption<Value>>;
  readonly placeholder?: string | undefined;
  readonly emptyLabel?: string | undefined;
  readonly loadingLabel?: string | undefined;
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

/**
 * Closed declarative searchable combobox control built on `@ui-sdk/react/combobox` and `Field`.
 * Supports local filtering by default and remote search via `onQueryChange` and `isLoading`.
 */
export function ComboboxControl<Value extends string = string>({
  label,
  items,
  value,
  readOnly,
  onValueChange,
  placeholder,
  emptyLabel = 'No matching options.',
  loadingLabel = 'Searching…',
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

  for (const item of items) {
    knownLabelsRef.current.set(item.value, item.label);
  }

  const effectiveDisabled = isDisabled || disabled;
  const hasError = error !== undefined && error.trim().length > 0;
  const effectiveFilter = filter ?? (onQueryChange !== undefined ? false : 'contains');
  const canClear = (isClearable ?? !required) && !effectiveDisabled && readOnly !== true;

  const handleValueChange: ComboboxValueChange<Value> = (nextValue, details) => {
    if (!isComboboxValueSelectable(items, nextValue)) {
      details.cancel();

      return;
    }

    onValueChange?.(nextValue, details);
  };

  const valueProps: ComboboxControlValueProps<Value> =
    readOnly === true ? { value, readOnly: true } : { value, onValueChange: handleValueChange };

  const queryProps =
    query !== undefined
      ? { query, onQueryChange: onQueryChange ?? (() => undefined) }
      : { ...(defaultQuery !== undefined && { defaultQuery }), ...(onQueryChange !== undefined && { onQueryChange }) };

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
        status={isLoading ? 'loading' : 'idle'}
        itemToLabel={(itemValue) => resolveComboboxLabel(itemValue, items, knownLabelsRef.current)}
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
          <Combobox.Status>{({ loading }) => (loading ? loadingLabel : null)}</Combobox.Status>
          <Combobox.Empty>{emptyLabel}</Combobox.Empty>
          <Combobox.List>
            {items.map((item) => (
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
