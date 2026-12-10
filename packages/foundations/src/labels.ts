import type { ReactNode } from 'react';

type ForbiddenRefreshPrefix = 'refresh' | 'reload' | 'refetch' | 're-fetch' | 're-load';
type RefreshModifierPrefix = 'force' | 'manual' | 'hard' | 'full' | 'auto' | 'quick';

/** Compile-time guard forbidding manual Refresh / Reload / Refetch action labels on page headers. */
export type NonRefreshLabel<Label extends string = string> =
  Lowercase<Label> extends
    | ForbiddenRefreshPrefix
    | `${ForbiddenRefreshPrefix} ${string}`
    | `${RefreshModifierPrefix} ${ForbiddenRefreshPrefix}`
    | `${RefreshModifierPrefix} ${ForbiddenRefreshPrefix} ${string}`
    ? never
    : Label;

type ForbiddenLoadingPrefix = 'loading' | 'checking' | 'fetching' | 'initializing';

/** Compile-time guard forbidding visible "Loading…", "Checking…", "Fetching…", and "Initializing…" labels in titles and headings. */
export type NonLoadingLabel<Label extends string = string> =
  Lowercase<Label> extends
    | ForbiddenLoadingPrefix
    | `${ForbiddenLoadingPrefix} ${string}`
    | `${ForbiddenLoadingPrefix}...`
    | `${ForbiddenLoadingPrefix}…`
    | `${ForbiddenLoadingPrefix}...${string}`
    | `${ForbiddenLoadingPrefix}…${string}`
    ? never
    : Label;

/** Compile-time guard rejecting literal loading strings when a title accepts either string or ReactNode. */
export type NonLoadingNode<Node extends ReactNode = ReactNode> = Node extends string ? NonLoadingLabel<Node> : Node;
