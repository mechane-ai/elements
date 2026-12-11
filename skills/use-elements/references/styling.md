# Themes, tokens and styles

## Zero consumer CSS (0.131.0 default setup)

Import `@mechane-ai/elements/styles.css` once at the app entry and delete all local `.css` files. Starting in `0.131.0`,
`@mechane-ai/elements/styles.css` includes the global `@layer reset` alongside compiled StyleX layers, so ordinary React
apps need:

- Zero local `.css` stylesheets (`mechane/no-consumer-stylesheet`)
- Zero consumer StyleX / CSS-in-JS / `<style>` authoring (`mechane/no-consumer-style-authoring`,
  `mechane/no-style-injection`)
- Zero inline `style={{ ... }}`, ad-hoc layout `className`s, or component style overrides (`mechane/no-inline-style`,
  `mechane/no-adhoc-layout-classname`, `mechane/no-style-override`)
- Zero consumer-authored `data-mechane-*` attributes (`mechane/no-reserved-markers`)

Mount `MechaneApp` from `@mechane-ai/elements/layout` as the single root—it mounts `ThemeProvider` automatically and
keeps `document.documentElement` synchronized so portaled menus, dialogs, and tooltips inherit the active theme. Read or
change `'system' | 'light' | 'dark'` anywhere with `useTheme()` (or `useOptionalTheme()` in portable widgets that may
mount outside `MechaneApp`/`ThemeProvider`) from `@mechane-ai/elements/theme`.

```tsx
import '@mechane-ai/elements/styles.css';
import { MechaneApp } from '@mechane-ai/elements/layout';

export function App() {
  return (
    <MechaneApp name="Arena" areas={areas} route={route} onNavigate={navigate} theme={{ defaultPreference: 'system' }}>
      {activePage}
    </MechaneApp>
  );
}
```

For SSR document roots or isolated previews without `MechaneApp`, use `ThemeProvider`, `themeProps`, or
`applyDocumentTheme` from `@mechane-ai/elements/theme` and spread `themeProps.light` or `themeProps.dark` onto its own
wrapper element (never merge it onto an element that spreads another `className`).

## Appearance comes from the components

- Choose a named `variant`, `tone`, or `density`. There is no size, padding, or radius prop.
- Bleed (`full`, `inset`, `reading`) and spacing are owned by the 5 closed page archetypes and 10 `Surface` factories.
- Do not restyle a control with a class, CSS override, or inline style. If a legitimate visual primitive is missing,
  propose it through the `extend-elements` Reference-First Admission Gate rather than patching around it in CSS.
- Text fields use 16px text on a coarse pointer and standalone controls give 44px targets. Leave both alone.

## CSS layers

`@mechane-ai/elements/styles.css` defines the top-level `reset` layer followed by StyleX `priority` layers. Never wrap
`@mechane-ai/elements/styles.css` inside another `@layer` rule, or base resets will override hover and focus states.

## Tokens & wrapper design-system authoring (`@mechane-ai/elements/extend`)

`@mechane-ai/elements/tokens` exports compiled runtime token references (`colors`, `spacing`, `typography`, `radii`,
`motion`, chart tones), and `/tokens.stylex` + `/constants.stylex` support StyleX authoring inside elements itself or in
an authoring-only wrapper design system (such as `@softmax-universe/toolbox-ui`). Consumer applications must not author
custom StyleX stylesheets, import `@mechane-ai/elements/extend`, or override library styles—compose public components
and closed surface descriptors instead.

Wrapper design systems that ship custom domain surfaces, table columns, detail items, or chart frames on top of
elements import `@mechane-ai/elements/extend` (`defineSurface`, `defineTableColumn`, `defineDetailItem`,
`ExtensionChartFrame`), compile their own StyleX modules against `@mechane-ai/elements/tokens.stylex` and
`@mechane-ai/elements/constants.stylex` (aliasing `/tokens.stylex` to `/tokens` at runtime and deriving dimensions with
CSS `calc()`, never JavaScript arithmetic on token references), and combine their emitted StyleX rules with
`@mechane-ai/elements/extend/stylex-rules.json` and `@mechane-ai/elements/extend/base.css` so downstream apps still
consume one compiled stylesheet with zero StyleX compiler.

## A nonce policy

When the Content Security Policy requires nonces, wrap the tree in `CSPProvider` from `@mechane-ai/elements/csp` with
the request's nonce, and keep that nonce through hydration. The application generates the nonce and owns the policy.
