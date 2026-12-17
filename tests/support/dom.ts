import assert from 'node:assert/strict';
import type { TestContext } from 'node:test';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

export function dom(context: TestContext) {
  const { JSDOM } = require('jsdom') as {
    JSDOM: new (markup: string, options: { pretendToBeVisual: boolean }) => { window: Window & typeof globalThis };
  };
  const { window: win } = new JSDOM('<main></main>', { pretendToBeVisual: true });
  const observers = new Map<Element, (width: number, height: number) => void>();
  class Observer {
    targets = new Set<Element>();
    callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
    }
    observe(target: Element) {
      this.targets.add(target);
      observers.set(target, (width, height) =>
        this.callback([{ target, contentRect: new win.DOMRect(0, 0, width, height) } as ResizeObserverEntry], this),
      );
    }
    unobserve(target: Element) {
      this.targets.delete(target);
      observers.delete(target);
    }
    disconnect() {
      for (const target of this.targets) this.unobserve(target);
    }
  }
  win.Element.prototype.getAnimations = () => [];
  win.ResizeObserver = Observer;
  win.matchMedia ??= (media) => Object.assign(new win.EventTarget(), { media, matches: false }) as MediaQueryList;
  const keys = [
    'window',
    'matchMedia',
    'DOMRect',
    'document',
    'Node',
    'Element',
    'HTMLElement',
    'HTMLFieldSetElement',
    'HTMLButtonElement',
    'HTMLInputElement',
    'HTMLAnchorElement',
    'SVGElement',
    'MutationObserver',
    'ResizeObserver',
    'Event',
    'KeyboardEvent',
    'MouseEvent',
    'PointerEvent',
    'FocusEvent',
    'getComputedStyle',
    'requestAnimationFrame',
    'cancelAnimationFrame',
  ] as const;
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  for (const key of keys)
    Object.defineProperty(globalThis, key, { value: win[key], configurable: true, writable: true });
  const container = win.document.querySelector('main')!;
  const root = createRoot(container);
  context.after(async () => {
    flushSync(() => root.unmount());
    await new Promise((resolve) => setTimeout(resolve, 0));
    win.close();
    for (const key of keys) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  const get = (selector: string) => {
    const element = container.querySelector<HTMLElement>(selector);
    assert.ok(element, selector);
    return element;
  };
  const fire = (el: Element, event: Event) =>
    flushSync(() => {
      el.dispatchEvent(event);
    });
  const key = (el: Element, keyName: string, shiftKey = false) => {
    for (const type of ['keydown', 'keyup'])
      fire(el, new win.KeyboardEvent(type, { key: keyName, shiftKey, bubbles: true, cancelable: true }));
  };
  const pointer = (el: Element, type: string, clientX: number, clientY: number, shiftKey = false) =>
    fire(
      el,
      new win.PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        pointerType: 'mouse',
        button: 0,
        buttons: type === 'pointerup' ? 0 : 1,
        clientX,
        clientY,
        shiftKey,
      }),
    );
  const resize = (el: Element, width: number, height: number) =>
    flushSync(() => {
      const callback = observers.get(el);
      assert.ok(callback);
      callback(width, height);
    });
  return { get, container, key, pointer, resize, render: (node: ReactNode) => flushSync(() => root.render(node)) };
}
