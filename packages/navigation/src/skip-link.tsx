import * as stylex from '@stylexjs/stylex';
import { mergeProps } from '@ui-sdk/react/primitive';
import type { ComponentProps, ReactNode } from 'react';
import { layers } from '../../foundations/src/constants.stylex.ts';
import { colors, controls, radii, spacing, typography } from '../../foundations/src/tokens.stylex.ts';

const styles = stylex.create({
  link: {
    'position': 'fixed',
    'top': spacing.md,
    'left': spacing.md,
    'zIndex': layers.skipLink,
    'transform': 'translateY(calc(-100% - 16px))',
    'padding': spacing.md,
    'boxSizing': 'border-box',
    'maxWidth': 'calc(100vw - 24px)',
    'overflowWrap': 'anywhere',
    'borderRadius': radii.sm,
    'backgroundColor': colors.surface,
    'color': colors.ink,
    'fontFamily': typography.fontFamily,
    'fontWeight': typography.mediumWeight,
    'fontSize': typography.bodySize,
    'lineHeight': typography.bodyLineHeight,
    'WebkitFontSmoothing': 'antialiased',
    'textDecorationLine': 'underline',
    ':focus': {
      transform: 'translateY(0)',
      outlineWidth: controls.focusWidth,
      outlineStyle: 'solid',
      outlineColor: colors.focus,
      outlineOffset: 2,
    },
  },
});

export type SkipLinkProps = Omit<ComponentProps<'a'>, 'href' | 'className' | 'style'> & {
  readonly href: string;
  readonly style?: never;
  readonly className?: never;
  readonly render?: never;
};

export function SkipLink(props: SkipLinkProps): ReactNode {
  return <a data-mechane-skip-link="" {...mergeProps(stylex.props(styles.link), props)} />;
}
