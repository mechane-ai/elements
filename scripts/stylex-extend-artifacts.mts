import { bundleAsync, transform } from 'lightningcss';
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { stylexTokenLayers } from '../.storybook/catalog/stylex-token-layers.ts';

export type StylexRuleTuple = readonly [string, Readonly<Record<string, unknown>>, number];

export type StylexRulesArtifact = {
  readonly formatVersion: 1;
  readonly elementsVersion: string;
  readonly stylexVersion: string;
  readonly classNamePrefix: 'x';
  readonly useCSSLayers: true;
  readonly rules: ReadonlyArray<StylexRuleTuple>;
};

export type StylexExtendArtifactsResult = {
  readonly rulesPath: string;
  readonly baseCssPath: string;
  readonly fileCount: number;
  readonly ruleCount: number;
};

const STYLEX_IMPORT_RE =
  /(?:from\s*['"](?:@stylexjs\/)?stylex['"]|import\s*\(\s*['"](?:@stylexjs\/)?stylex['"]\s*\)|require\s*\(\s*['"](?:@stylexjs\/)?stylex['"]\s*\))/;

const IGNORED_SOURCE_RE = /\.(?:stories|test)\.tsx?$|\.d\.tsx?$/;
const SOURCE_EXT_RE = /\.tsx?$/;

type BabelTransformResult = {
  readonly code?: string | null;
  readonly metadata?: { readonly stylex?: ReadonlyArray<StylexRuleTuple> };
};

type BabelCoreLike = {
  readonly transformAsync: (
    code: string,
    options: Readonly<Record<string, unknown>>,
  ) => Promise<BabelTransformResult | null>;
};

type StylexBabelPluginLike = {
  readonly withOptions: (options: Readonly<Record<string, unknown>>) => unknown;
  readonly processStylexRules: (
    rules: ReadonlyArray<StylexRuleTuple>,
    options: { readonly useLayers?: boolean; readonly enableLTRRTLComments?: boolean },
  ) => string;
};

function loadStylexToolchain(root: string): {
  readonly babel: BabelCoreLike;
  readonly stylexPlugin: StylexBabelPluginLike;
  readonly syntaxTypescript: unknown;
  readonly syntaxJsx: unknown;
} {
  const unpluginManifest = realpathSync(join(root, 'node_modules/@stylexjs/unplugin/package.json'));
  const requireFromUnplugin = createRequire(unpluginManifest);
  const babel = requireFromUnplugin('@babel/core') as BabelCoreLike;
  const stylexModule = requireFromUnplugin('@stylexjs/babel-plugin') as
    | StylexBabelPluginLike
    | { readonly default: StylexBabelPluginLike };
  const stylexPlugin = 'default' in stylexModule ? stylexModule.default : stylexModule;
  const tsModule = requireFromUnplugin('@babel/plugin-syntax-typescript') as { readonly default?: unknown };
  const jsxModule = requireFromUnplugin('@babel/plugin-syntax-jsx') as { readonly default?: unknown };

  return {
    babel,
    stylexPlugin,
    syntaxTypescript: tsModule.default ?? tsModule,
    syntaxJsx: jsxModule.default ?? jsxModule,
  };
}

function listRuntimePackageSources(dir: string, acc: string[] = []): string[] {
  const entries = readdirSync(dir, { withFileTypes: true }).toSorted((left, right) =>
    left.name.localeCompare(right.name),
  );

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);

    if (entry.isDirectory()) {
      listRuntimePackageSources(fullPath, acc);
      continue;
    }

    if (SOURCE_EXT_RE.test(entry.name) && !IGNORED_SOURCE_RE.test(entry.name)) {
      acc.push(fullPath);
    }
  }

  return acc;
}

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

/**
 * Compiles `@mechane-ai/elements` StyleX rule tuples (including `tokens.stylex.ts` and `constants.stylex.ts` metadata)
 * into `dist/extend/stylex-rules.json` and emits the non-StyleX global stylesheet `dist/extend/base.css`.
 */
export async function emitStylexExtendArtifacts(root: string): Promise<StylexExtendArtifactsResult> {
  const repoRoot = resolve(root);
  const manifest = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')) as {
    readonly version: string;
    readonly dependencies: Readonly<Record<string, string>>;
  };
  const stylexVersion = manifest.dependencies['@stylexjs/stylex'];

  if (typeof stylexVersion !== 'string') {
    throw new Error('package.json must declare @stylexjs/stylex');
  }

  const { babel, stylexPlugin, syntaxTypescript, syntaxJsx } = loadStylexToolchain(repoRoot);
  const sourceFiles = listRuntimePackageSources(join(repoRoot, 'packages'));
  const dedupedRules: StylexRuleTuple[] = [];
  const seenRules = new Set<string>();
  let compiledFiles = 0;

  for (const filePath of sourceFiles) {
    const code = readFileSync(filePath, 'utf8');

    if (!STYLEX_IMPORT_RE.test(code)) {
      continue;
    }

    compiledFiles += 1;

    const result = await babel.transformAsync(code, {
      babelrc: false,
      filename: filePath,
      plugins: [
        [syntaxTypescript, { isTSX: filePath.endsWith('.tsx') }],
        syntaxJsx,
        stylexPlugin.withOptions({
          importSources: ['stylex', '@stylexjs/stylex'],
          treeshakeCompensation: true,
          dev: false,
          classNamePrefix: 'x',
          unstable_moduleResolution: { type: 'commonJS', rootDir: repoRoot },
        }),
      ],
    });

    const rules = result?.metadata?.stylex;

    if (!Array.isArray(rules)) {
      continue;
    }

    for (const rule of rules) {
      const signature = JSON.stringify(rule);

      if (!seenRules.has(signature)) {
        seenRules.add(signature);
        dedupedRules.push(rule);
      }
    }
  }

  // Verify the collected rules compile cleanly with token layers and resolved StyleX constants.
  const compiledCss = stylexPlugin.processStylexRules(dedupedRules, { useLayers: true });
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
    stylexVersion,
    classNamePrefix: 'x',
    useCSSLayers: true,
    rules: dedupedRules,
  };

  const baseCss = await emitBaseCss(repoRoot);
  const extendDir = join(repoRoot, 'dist/extend');
  const rulesPath = join(extendDir, 'stylex-rules.json');
  const baseCssPath = join(extendDir, 'base.css');

  mkdirSync(extendDir, { recursive: true });
  writeFileSync(rulesPath, `${JSON.stringify(artifact)}\n`, 'utf8');
  writeFileSync(baseCssPath, baseCss, 'utf8');

  return { rulesPath, baseCssPath, fileCount: compiledFiles, ruleCount: dedupedRules.length };
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === import.meta.filename) {
  const root = resolve(import.meta.dirname, '..');
  const result = await emitStylexExtendArtifacts(root);

  console.log(
    `Emitted StyleX extend artifacts: ${String(result.ruleCount)} rules from ${String(result.fileCount)} files`,
  );
}
