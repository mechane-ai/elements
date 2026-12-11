import { mock } from 'bun:test';

const identity = <T>(value: T): T => value;

mock.module('@stylexjs/stylex', () => ({
  create: identity,
  defineVars: identity,
  defineConsts: identity,
  createTheme: (_vars: unknown, value: unknown) => value,
  props: () => ({}),
  keyframes: () => '',
  defaultMarker: () => ({}),
  when: {
    ancestor: identity,
    descendant: identity,
    siblingBefore: identity,
    siblingAfter: identity,
    anySibling: identity,
  },
}));
