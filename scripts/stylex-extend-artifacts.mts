import stylex, { type Rule } from '@stylexjs/babel-plugin';
import { bundleAsync, transform } from 'lightningcss';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import type { PluginOption } from 'vite';
import { stylexPlugin } from '../.storybook/catalog/index.ts';
import { stylexTokenLayers } from '../.storybook/catalog/stylex-token-layers.ts';
import manifest from '../package.json' with { type: 'json' };
import type { StylexRulesArtifact } from './schemas.mts';

type TransformedFile = {
  readonly opts: { readonly filename: string };
  readonly metadata: { readonly stylex?: Rule[] };
};

async function emitBaseCss(root: string): Promise<string> {
  const requireFromRoot = createRequire(join(root, 'package.json'));
  const entryCss = join(root, 'packages/foundations/src/styles.css');
  const bundled = await bundleAsync({
    filename: entryCss,
    minify: false,
    resolver: {
      resolve(specifier, from) {
        if (specifier.startsWith('.') || specifier.startsWith('/')) {
          return resolve(dirname(from), specifier);
        }

        return requireFromRoot.resolve(specifier);
      },
    },
  });

  const css = bundled.code.toString();

  assert.ok(css.includes('@layer ui-sdk'), 'dist/extend/base.css must include the ui-sdk layer');
  assert.ok(css.includes('@layer reset'), 'dist/extend/base.css must include the reset layer');
  assert.ok(css.includes('sd-fadeIn'), 'dist/extend/base.css must inline streamdown styles');
  assert.doesNotMatch(css, /@layer\s+priority[1-5]\s*\{/, 'dist/extend/base.css must not include StyleX atomic layers');

  return css;
}

function serializeRules(files: ReadonlyMap<string, Rule[]>): string {
  // Vite may finish modules in any order. Preserve the original source path order for /extend.
  const dedupedRules: Rule[] = [];
  const seenRules = new Set<string>();
  for (const [, rules] of [...files].toSorted(([left], [right]) => left.localeCompare(right, 'en'))) {
    for (const rule of rules) {
      const signature = JSON.stringify(rule);
      if (!seenRules.has(signature)) {
        seenRules.add(signature);
        dedupedRules.push(rule);
      }
    }
  }

  // Verify the collected rules compile cleanly with token layers and resolved StyleX constants.
  const compiledCss = stylex.processStylexRules(dedupedRules, { useLayers: true });
  const layeredCss = transform({
    filename: 'stylex.css',
    code: Buffer.from(compiledCss),
    visitor: stylexTokenLayers(),
  }).code.toString();

  assert.ok(layeredCss.includes('--x169lqhw'), 'Compiled StyleX rules must include canonical token variables');
  assert.match(layeredCss, /z-index:\s*30\b/, 'Compiled StyleX rules must resolve layers.popup constant');
  assert.ok(layeredCss.includes('@media'), 'Compiled StyleX rules must resolve conditions constants');

  const artifact: StylexRulesArtifact = {
    formatVersion: 1,
    elementsVersion: manifest.version,
    stylexVersion: manifest.dependencies['@stylexjs/stylex'],
    classNamePrefix: 'x',
    useCSSLayers: true,
    rules: dedupedRules,
  };

  return `${JSON.stringify(artifact)}\n`;
}

/** Share Vite's StyleX transformation with the wrapper compiler via the public Babel post hook. */
export function stylexLibrary(): PluginOption {
  const files = new Map<string, Rule[]>();
  const collect = {
    post({ opts, metadata }: TransformedFile) {
      assert.ok(Array.isArray(metadata.stylex), `StyleX metadata missing for ${opts.filename}`);
      files.set(opts.filename, metadata.stylex);
    },
  };

  return [
    stylexPlugin([collect]),
    {
      name: 'elements:extend',
      apply: 'build',
      buildStart() {
        files.clear();
      },
      async generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'extend/stylex-rules.json', source: serializeRules(files) });
        this.emitFile({
          type: 'asset',
          fileName: 'extend/base.css',
          source: await emitBaseCss(this.environment.config.root),
        });
      },
    },
  ];
}
