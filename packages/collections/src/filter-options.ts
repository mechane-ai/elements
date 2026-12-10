export type FilterOptionLike = { readonly value: string; readonly label: string };

/**
 * Ensures every filter option list includes an option matching `defaultValue` so no active filter can ever get stuck
 * unclearable.
 */
export function normalizeFilterOptions<Option extends FilterOptionLike>(group: {
  readonly defaultValue: string;
  readonly options: ReadonlyArray<Option>;
}): ReadonlyArray<Option | FilterOptionLike> {
  if (group.options.some((option) => option.value === group.defaultValue)) {
    return group.options;
  }

  return [{ value: group.defaultValue, label: 'All' }, ...group.options];
}
