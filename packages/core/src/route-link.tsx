import { definePrimitive } from '@ui-sdk/core';
import { createParts } from '@ui-sdk/react/primitive';
import type { PartProps } from '@ui-sdk/react/primitive';
import type { ComponentProps, ComponentType, MouseEvent, ReactNode } from 'react';
import { isCurrentPageClick } from '../../foundations/src/current-page-click.ts';

type LinkOptions = { readonly destination: string | undefined; readonly current: ComponentProps<'a'>['aria-current'] };

export type RouteLinkProps = ComponentProps<'a'> & {
  /**
   * Client-side navigation handler. Automatically ignores modified/non-primary clicks (meta, ctrl, shift, alt, non-left
   * button, `download`, external `target`), calls `event.preventDefault()`, and invokes `onNavigate()`.
   */
  readonly onNavigate?: (() => void) | undefined;
};

function linkState({ destination, current }: LinkOptions) {
  return { href: destination ?? null, current: current ?? null };
}

const link = definePrimitive({
  name: 'link',
  options: { destination: 'string', current: 'value' },
  state: linkState,
  sync: linkState,
  controlled: ['href', 'current'],
  api: (context) => ({
    /** Follows the link as a press does, so the application's router and the browser decide what happens. */
    follow: () => context.element('root')?.click(),
  }),
  slots: (slot) => ({ root: slot({}) }),
  agent: { actions: ['follow'] },
});

/** The anchor behind every elements link. An agent reads its destination and whether it is current, and follows it. */
export const Link: ComponentType<Omit<PartProps<'a'>, 'id'> & LinkOptions> = createParts(link, { root: 'a' }).Root;

/** A native anchor for an application's routes. Without a destination it stays a plain anchor. */
export function RouteLink({ onNavigate, onClick, ...props }: RouteLinkProps): ReactNode {
  const handleClick =
    onNavigate === undefined
      ? onClick
      : (event: MouseEvent<HTMLAnchorElement>): void => {
          onClick?.(event);

          if (event.defaultPrevented || !isCurrentPageClick(event)) {
            return;
          }

          event.preventDefault();
          onNavigate();
        };

  if (props.href === undefined) {
    return <a {...props} {...(handleClick !== undefined && { onClick: handleClick })} />;
  }

  return (
    <Link
      destination={props.href}
      current={props['aria-current']}
      render={<a {...props} {...(handleClick !== undefined && { onClick: handleClick })} />}
    />
  );
}
