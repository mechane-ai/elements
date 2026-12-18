import * as stylex from '@stylexjs/stylex';
import { dispatch } from '@ui-sdk/core';
import { useShortcut } from '@ui-sdk/react/shortcuts';
import { ToolbarButton, ToolbarInput } from '@ui-sdk/react/toolbar';
import { ListFilter, Search, X } from 'lucide-react';
import { Children, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconButton } from '../../core/src/index.ts';
import { PendingChrome } from '../../feedback/src/async-region.tsx';
import { ButtonPlaceholder, FieldPlaceholder } from '../../feedback/src/control-placeholders.tsx';
import { Input } from '../../forms/src/index.ts';
import { useTabBarActionsSlot } from '../../foundations/src/tab-bar-actions-context.tsx';
import { spacing } from '../../foundations/src/tokens.stylex.ts';
import { Popover } from '../../overlays/src/index.ts';
import { FilterChips } from './collection-controls.tsx';
import type { FilterRemoveDetails } from './collection-controls.tsx';
import { CollectionFilters, normalizeFilterOptions } from './collection-filters.tsx';
import type { CollectionFilter } from './collection-filters.tsx';
import { ControlToolbar } from './control-toolbar.tsx';
import { QueryControls } from './query-controls.tsx';
import type { CollectionSearch } from './query-controls.tsx';

const styles = stylex.create({
  controls: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'nowrap',
    flexShrink: 1,
    justifyContent: 'flex-end',
    gap: spacing.sm,
    minWidth: 0,
    maxWidth: '100%',
  },
  find: {
    display: 'flex',
    alignItems: 'center',
    gap: spacing.xs,
    flex: '0 1 clamp(110px, 34cqi, 240px)',
    minWidth: 96,
    maxWidth: '100%',
  },
  input: { minWidth: 0, flex: 1 },
  contents: { display: 'contents' },
  popup: { width: 320, maxWidth: 'calc(100vw - 32px)' },
});

// The tab bar can wrap its controls onto another line outside the page's loading region.
export function PendingTabControls({
  find,
  hasFilters,
}: {
  readonly find: 'button' | 'field' | undefined;
  readonly hasFilters: boolean;
}): ReactNode {
  const slot = useTabBarActionsSlot();
  if (slot === null || (find === undefined && !hasFilters)) {
    return null;
  }

  return createPortal(
    <span aria-hidden inert>
      <PendingChrome>
        <span {...stylex.props(styles.controls)}>
          {find === 'button' && <ButtonPlaceholder isIconOnly />}
          {find === 'field' && (
            <span {...stylex.props(styles.find)}>
              <FieldPlaceholder xstyle={styles.input} />
              <ButtonPlaceholder isIconOnly />
            </span>
          )}
          {hasFilters && <ButtonPlaceholder isIconOnly />}
        </span>
      </PendingChrome>
    </span>,
    slot,
  );
}

export type CollectionControlsProps = {
  readonly label?: string;
  readonly search?: CollectionSearch;
  readonly filters?: ReadonlyArray<CollectionFilter>;
  readonly filterContent?: (close: () => void) => ReactNode;
  readonly chips?: ReadonlyArray<{
    readonly id: string;
    readonly label: string;
    readonly onRemove: (details: FilterRemoveDetails) => void;
  }>;
  /** Single atomic clear-all callback; prevents stale-closure overwrite between filter and search setters. */
  readonly onClearAll?: (() => void) | undefined;
  readonly viewActions?: ReactNode;
  readonly display?: ReactNode;
};

export function useCollectionControls({
  label = 'Collection controls',
  search,
  filters = [],
  filterContent,
  chips = [],
  onClearAll,
  viewActions,
  display,
  isPlaceholder = false,
  isReady,
}: CollectionControlsProps & { isPlaceholder?: boolean; isReady: boolean }) {
  const [region, setRegion] = useState<HTMLElement | null>(null);
  const [isFinding, setFinding] = useState(false);
  const [isFilterOpen, setFilterOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const collectionControls = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pendingTriggerFocus = useRef(false);
  const normalizedFilters = useMemo(
    () =>
      filters.map((group) => {
        const options = normalizeFilterOptions(group);

        return options === group.options ? group : { ...group, options };
      }),
    [filters],
  );
  const selections = useMemo(
    () => Object.fromEntries(normalizedFilters.map((group) => [group.id, group.value])),
    [normalizedFilters],
  );
  const isUnavailable = isPlaceholder || !isReady;
  const isOpen = search !== undefined && (isFinding || search.value.length > 0);

  useLayoutEffect(() => {
    if (isFinding && !isPlaceholder && isReady) {
      pendingTriggerFocus.current = false;
      input.current?.focus();
      input.current?.select();
    } else if (!isOpen && pendingTriggerFocus.current) {
      pendingTriggerFocus.current = false;
      focusControl();
    }
  }, [isFinding, isOpen, isPlaceholder, isReady]);

  function focusControl() {
    (trigger.current ?? collectionControls.current?.querySelector<HTMLButtonElement>('button'))?.focus();
  }

  function openSearch() {
    if (search !== undefined && !isPlaceholder && isReady) {
      input.current?.focus();
      input.current?.select();
      setFinding(true);
    }
  }

  function close(reason: 'clear-press' | 'escape-key', event: Event) {
    if (search !== undefined) {
      dispatch({ options: () => search }, 'onChange', '', { reason, event });
    }

    pendingTriggerFocus.current = true;
    setFinding(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!isOpen || event.defaultPrevented || event.key !== 'Escape') {
      return;
    }

    if (!(event.target instanceof Element)) {
      return;
    }

    if (
      event.target.closest(
        '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-native-find], input:not([data-view-find]), textarea, select',
      ) !== null
    ) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    close('escape-key', event.nativeEvent);
  }

  const shortcutOptions = {
    description: `Find in ${label}`,
    ...(region !== null && { layer: region }),
    when: () => {
      if (region === null) {
        return false;
      }

      const active = region.ownerDocument.activeElement;
      const selection = region.ownerDocument.getSelection();

      if (
        active === null ||
        selection?.isCollapsed === false ||
        active.closest(
          '[data-native-find], article, pre, code, textarea, select, input:not([data-view-find]), [contenteditable="true"], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]',
        ) !== null
      ) {
        return false;
      }

      return (
        active.closest('[data-table-query]') === region ||
        (active === region.ownerDocument.body &&
          region.ownerDocument.querySelectorAll('[data-view-find-trigger], [data-view-find]').length === 1)
      );
    },
  };

  const canFind = region !== null && search !== undefined && !isUnavailable;

  useShortcut(canFind ? '/' : null, openSearch, shortcutOptions);
  useShortcut(canFind ? 'mod+f' : null, openSearch, shortcutOptions);

  const activeChips = normalizedFilters
    .filter((group) => group.value !== group.defaultValue)
    .map((group) => ({
      id: `filter:${group.id}`,
      label: group.options.find((option) => option.value === group.value)?.label ?? group.value,
      onRemove: (details: FilterRemoveDetails) => group.onChange(group.defaultValue, details),
    }));

  for (const chip of chips) {
    activeChips.push({ ...chip, id: `chip:${chip.id}` });
  }

  const hasActiveSearch = Boolean(search?.value.trim());
  const shouldShowClearAll = activeChips.length >= 2 || (activeChips.length >= 1 && hasActiveSearch);

  function clearAll(): void {
    if (onClearAll !== undefined) {
      onClearAll();

      if (search !== undefined && (isFinding || search.value.length > 0)) {
        setFinding(false);
      }

      focusControl();

      return;
    }

    for (const group of normalizedFilters) {
      if (group.value !== group.defaultValue) {
        dispatch({ options: () => group }, 'onChange', group.defaultValue, { reason: 'remove-press' });
      }
    }

    for (const chip of chips) {
      dispatch(
        {
          options: () => ({
            onRemove: (_id: string, details: FilterRemoveDetails) => {
              chip.onRemove(details);
            },
          }),
        },
        'onRemove',
        chip.id,
        { reason: 'remove-press' },
      );
    }

    if (search !== undefined && search.value.length > 0) {
      dispatch({ options: () => search }, 'onChange', '', { reason: 'clear-press' });
      setFinding(false);
    }

    focusControl();
  }

  const hasFilters = filterContent !== undefined || normalizedFilters.length > 0;
  const hasExtras = Children.toArray([viewActions, display]).length > 0;
  const hasActions = search !== undefined || hasFilters || hasExtras;
  const searchLabel = search?.label ?? 'Search this view';
  const searchPlaceholder = search?.placeholder ?? 'Find in view…';

  // The controls are one UI SDK toolbar, or a group of the collection toolbar around them: one Tab stop either way.
  const actions = hasActions ? (
    <ControlToolbar
      aria-label={label}
      render={
        <QueryControls
          search={search}
          groups={normalizedFilters}
          selections={selections}
          isDisabled={isUnavailable}
          ref={collectionControls}
          aria-hidden={isUnavailable}
          inert={isUnavailable}
          {...stylex.props(styles.controls)}
        />
      }
    >
      {search !== undefined && !isOpen && (
        <ToolbarButton
          disabled={isPlaceholder}
          render={
            <IconButton
              ref={trigger}
              type="button"
              aria-label="Find in view"
              title="Find in view"
              data-view-find-trigger
              aria-expanded={isOpen}
              onClick={openSearch}
            />
          }
        >
          <Search size={14} aria-hidden />
        </ToolbarButton>
      )}
      {isOpen && (
        <div {...stylex.props(styles.find)}>
          <ToolbarInput
            disabled={isPlaceholder}
            render={
              <Input
                ref={input}
                type="search"
                data-view-find
                aria-label={searchLabel}
                placeholder={searchPlaceholder}
                value={search.value}
                onValueChange={search.onChange}
                onKeyDown={(event) => {
                  const shouldSubmit = event.key === 'Enter' && search.onSubmit !== undefined;

                  if (shouldSubmit) {
                    event.preventDefault();
                    dispatch({ options: () => search }, 'onSubmit', search.value, {
                      reason: 'enter-key',
                      event: event.nativeEvent,
                    });
                  }

                  if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    close('escape-key', event.nativeEvent);
                  }
                }}
                xstyle={styles.input}
              />
            }
          />
          <ToolbarButton
            render={
              <IconButton
                type="button"
                variant="ghost"
                data-view-find-close
                aria-label="Close search"
                title="Close search (Esc)"
                onClick={(event) => close('clear-press', event.nativeEvent)}
              />
            }
          >
            <X size={14} aria-hidden />
          </ToolbarButton>
        </div>
      )}
      {filterContent === undefined ? (
        normalizedFilters.length > 0 ? (
          <CollectionFilters groups={normalizedFilters} />
        ) : null
      ) : (
        <Popover.Root open={isFilterOpen} onOpenChange={setFilterOpen}>
          <Popover.Trigger render={<ToolbarButton render={<IconButton aria-label="Filters" title="Filters" />} />}>
            <ListFilter size={14} aria-hidden />
          </Popover.Trigger>
          <Popover.Popup align="end" {...stylex.props(styles.popup)}>
            <Popover.Title>Filters</Popover.Title>
            {filterContent(() => setFilterOpen(false))}
          </Popover.Popup>
        </Popover.Root>
      )}
      {viewActions}
      {display}
    </ControlToolbar>
  ) : undefined;

  return {
    /** Spread on the collection's enclosing region to own Find shortcuts while focus is inside. */
    findRegion: { 'ref': setRegion, 'data-table-query': '', onKeyDown },
    openSearch,
    clearAll,
    onKeyDown,
    actions,
    chips: activeChips.length > 0 && (
      <div aria-hidden={isUnavailable} inert={isUnavailable} {...stylex.props(styles.contents)}>
        <FilterChips
          filters={activeChips}
          onRemove={(id, details) => {
            focusControl();
            activeChips.find((chip) => chip.id === id)?.onRemove(details);
          }}
          {...(shouldShowClearAll && { onClearAll: clearAll })}
        />
      </div>
    ),
  };
}
