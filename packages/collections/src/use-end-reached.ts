import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

type EndReachedOptions = {
  readonly end: RefObject<HTMLElement | null>;
  readonly viewport?: RefObject<HTMLElement | null> | undefined;
  readonly onEndReached?: (() => void) | undefined;
  readonly content: unknown;
};

export function useEndReached({ end, viewport, onEndReached, content }: EndReachedOptions): void {
  const callbackRef = useRef(onEndReached);
  callbackRef.current = onEndReached;
  const isEnabled = onEndReached !== undefined;

  useEffect(() => {
    if (!isEnabled || end.current === null) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          callbackRef.current?.();
        }
      },
      { root: viewport?.current ?? null },
    );

    observer.observe(end.current);

    return () => observer.disconnect();
  }, [end, viewport, isEnabled, content]);
}
