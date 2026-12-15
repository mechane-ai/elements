import stylex from '@stylexjs/unplugin/vite';
import type { PluginOption } from 'vite';
import { stylexTokenLayers } from './stylex-token-layers.ts';

/** Builds and catalogs extract the same StyleX layers and resolve defining modules the same way. */
export function stylexPlugin(plugins: readonly object[] = []): PluginOption {
  // @stylexjs/unplugin documents babelConfig but omits it from UserOptions in 0.19.
  const babel = { babelConfig: { plugins } };
  return stylex({
    ...babel,
    useCSSLayers: true,
    runtimeInjection: false,
    unstable_moduleResolution: { type: 'commonJS' },
    lightningcssOptions: { visitor: stylexTokenLayers },
  });
}
