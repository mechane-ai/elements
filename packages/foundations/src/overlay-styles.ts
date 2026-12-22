import * as stylex from '@stylexjs/stylex';
import { layers } from './constants.stylex.ts';
import { colors, spacing, typography } from './tokens.stylex.ts';

export const overlayStyles = stylex.create({
  backdrop: {
    position: 'fixed',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.overlay,
    zIndex: layers.backdrop,
  },
  title: {
    margin: 0,
    fontFamily: typography.fontFamily,
    WebkitFontSmoothing: 'antialiased',
    fontSize: typography.sectionSize,
    lineHeight: typography.sectionLineHeight,
    fontWeight: typography.strongWeight,
    color: colors.ink,
    overflowWrap: 'anywhere',
  },
  description: {
    margin: 0,
    fontFamily: typography.fontFamily,
    WebkitFontSmoothing: 'antialiased',
    fontSize: typography.bodySize,
    lineHeight: typography.bodyLineHeight,
    fontWeight: typography.regularWeight,
    color: colors.muted,
    overflowWrap: 'anywhere',
  },
  content: { display: 'flex', flexDirection: 'column', gap: spacing.lg, minWidth: 0 },
});
