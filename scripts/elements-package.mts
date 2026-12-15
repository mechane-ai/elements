import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import {
  decodeElementsReleaseMetadata,
  decodePackageManifest,
  type ElementsReleaseAsset,
  type ElementsReleaseMetadata,
} from './schemas.mts';

export { decodeElementsReleaseMetadata };
export type { ElementsReleaseAsset, ElementsReleaseMetadata };

const TOOLING_EXPORT_TARGETS: Readonly<Record<string, { readonly types: string; readonly default: string }>> = {
  './check': { types: './bin/mechane-elements-check.d.mts', default: './bin/mechane-elements-check.mjs' },
  './catalog': { types: './bin/mechane-elements-catalog.d.mts', default: './bin/mechane-elements-catalog.mjs' },
};

const STATIC_DIST_EXPORTS: Readonly<Record<string, string>> = {
  './catalog.json': './dist/catalog.json',
  './extend/stylex-rules.json': './dist/extend/stylex-rules.json',
  './extend/base.css': './dist/extend/base.css',
};

/**
 * Resolves a release asset tarball path portably beneath `releaseDir` using its relative `name` first so downloaded
 * CI artifacts do not depend on the build runner's temporary directory path.
 */
export function resolveReleaseAssetPath(releaseDir: string, asset: ElementsReleaseAsset): string {
  assert.ok(
    asset.name.length > 0 && !/[\\/]/.test(asset.name) && asset.name !== '.' && asset.name !== '..',
    `Invalid release asset filename: ${asset.name}`,
  );
  const root = resolve(releaseDir);
  const candidate = join(root, asset.name);
  if (existsSync(candidate)) {
    return candidate;
  }
  return resolve(root, asset.path);
}

/** Builds `@mechane-ai/elements` from a root checkout and packs its publishable npm tarball. */
export function buildElementsPackage(
  source: string,
  destination: string,
  options: { readonly allowDirty?: boolean; readonly skipBuild?: boolean } = {},
): ElementsReleaseMetadata {
  const root = resolve(source);
  const output = resolve(destination);
  const git = (...args: ReadonlyArray<string>) =>
    execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();

  if (options.allowDirty !== true) {
    assert.equal(git('status', '--porcelain'), '', 'Build @mechane-ai/elements from a clean checkout');
  }

  const commit = options.allowDirty === true ? 'local' : git('rev-parse', 'HEAD');
  const rawManifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as Record<string, unknown>;
  const manifest = decodePackageManifest(rawManifest);

  assert.equal(manifest.name, '@mechane-ai/elements');
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  mkdirSync(output, { recursive: true });
  if (options.skipBuild !== true || !existsSync(join(root, 'dist'))) {
    execFileSync('bun', ['run', 'build'], { cwd: root, stdio: 'inherit' });
  }

  const staged = join(output, 'package');
  const distribution = join(staged, 'dist');
  cpSync(join(root, 'dist'), distribution, { recursive: true });

  // StyleX hashes references from the package and defining path, which must match the compiled CSS.
  for (const [name, definition] of Object.entries(manifest.exports)) {
    if (!name.endsWith('.stylex')) {
      continue;
    }
    assert.equal(typeof definition, 'string', `StyleX export ${name} must be a package-relative source path`);
    const sourcePath = definition as string;
    mkdirSync(dirname(join(staged, sourcePath)), { recursive: true });
    copyFileSync(join(root, sourcePath), join(staged, sourcePath));
  }

  for (const directory of ['skills', 'bin', 'recipes', 'templates']) {
    cpSync(join(root, directory), join(staged, directory), { recursive: true });
  }

  copyFileSync(join(root, 'README.md'), join(staged, 'README.md'));
  copyFileSync(join(root, 'LICENSE'), join(staged, 'LICENSE'));

  const notice = readFileSync(join(root, 'NOTICE'), 'utf8');
  const streamdownLicense = readFileSync(join(root, 'node_modules/streamdown/LICENSE'), 'utf8');
  writeFileSync(join(staged, 'NOTICE'), `${notice}\nBundled Streamdown stylesheet\n\n${streamdownLicense}\n`);

  assert.ok(
    manifest.scripts['build'] && manifest.devDependencies['typescript'],
    'elements needs its canonical build and compiler',
  );

  for (const [dependency, range] of [
    ...Object.entries(manifest.dependencies),
    ...Object.entries(manifest.optionalDependencies ?? {}),
  ]) {
    assert.equal(typeof range, 'string');
    assert.doesNotMatch(String(range), /^(workspace|file|link):/, `Publish ${dependency} with a registry version`);
  }

  assert.equal(manifest.publishConfig.access, 'public');

  const exports = Object.fromEntries(
    Object.entries(manifest.exports).map(([name, target]) => {
      if (name === './styles.css') {
        // Discover the single top-level compiled stylesheet in `dist/` (ignoring `dist/extend/base.css`).
        const stylesheets = readdirSync(distribution, { withFileTypes: true }).filter(
          (entry) => entry.isFile() && entry.name.endsWith('.css'),
        );
        assert.equal(stylesheets.length, 1, 'Publish one compiled elements stylesheet');
        const mainStylesheet = stylesheets[0];
        assert.ok(mainStylesheet, 'Missing compiled elements stylesheet in dist/');
        return [name, `./dist/${mainStylesheet.name}`];
      }

      const staticDistTarget = STATIC_DIST_EXPORTS[name];
      if (staticDistTarget !== undefined) {
        assert.ok(
          existsSync(join(staged, staticDistTarget)),
          `Missing build artifact for ${name}: ${staticDistTarget}`,
        );
        return [name, staticDistTarget];
      }

      const toolingTarget = TOOLING_EXPORT_TARGETS[name];
      if (toolingTarget !== undefined) {
        assert.ok(
          existsSync(join(staged, toolingTarget.types)),
          `Missing tooling declaration for ${name}: ${toolingTarget.types}`,
        );
        assert.ok(
          existsSync(join(staged, toolingTarget.default)),
          `Missing tooling module for ${name}: ${toolingTarget.default}`,
        );
        return [name, toolingTarget];
      }

      if (name.endsWith('.stylex')) {
        assert.equal(typeof target, 'string', `StyleX export ${name} must be a string path`);
        const stylexPath = target as string;
        assert.ok(existsSync(join(staged, stylexPath)), `Missing StyleX defining module for ${name}: ${stylexPath}`);
        return [name, stylexPath];
      }

      assert.equal(typeof target, 'string', `Browser export ${name} must point to a TypeScript source module`);
      const sourceTarget = target as string;
      assert.match(sourceTarget, /^\.\/.+\.tsx?$/, `Unexpected source target for ${name}: ${sourceTarget}`);
      const types = `./dist/${sourceTarget.slice(2).replace(/\.tsx?$/, '.d.ts')}`;
      const entry = `./dist/${name === '.' ? 'index' : name.slice(2)}.js`;
      assert.ok(existsSync(join(staged, types)), `Missing declaration for ${name}`);
      assert.ok(existsSync(join(staged, entry)), `Missing bundle for ${name}`);
      return [name, { types, import: entry }];
    }),
  );

  // Preserve non-dev manifest fields (such as `repository` and `peerDependenciesMeta`) while omitting dev-only keys.
  const {
    scripts: _scripts,
    devDependencies: _devDependencies,
    publishConfig: _publishConfig,
    ...published
  } = rawManifest;
  writeFileSync(join(staged, 'package.json'), `${JSON.stringify({ ...published, exports }, null, 2)}\n`);

  const name = `mechane-elements-${manifest.version}.tgz`;
  const archive = join(output, name);
  execFileSync('bun', ['pm', 'pack', '--filename', archive, '--ignore-scripts', '--quiet'], {
    cwd: staged,
    stdio: 'inherit',
  });

  const bytes = readFileSync(archive);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const tag = `v${manifest.version}`;
  const release = decodeElementsReleaseMetadata({
    commit,
    version: manifest.version,
    tag,
    body: `mechane elements ${manifest.version}\n\nReact components, tokens, layouts, charts, extension SDK, AST checker, and DOM verifier built from public source ${commit}.`,
    assets: [{ name, path: archive, sha256, bytes: bytes.length }],
  });

  writeFileSync(join(output, 'elements-release.json'), `${JSON.stringify(release, null, 2)}\n`);
  return release;
}

/** Builds and packs a local `@mechane-ai/elements` tarball for testing in consumer repositories. */
export function packLocalElementsPackage(
  source: string,
  destination: string,
  options: { readonly skipBuild?: boolean } = {},
): ElementsReleaseAsset {
  const root = resolve(source);
  const target = resolve(destination);
  const workspace = mkdtempSync(join(tmpdir(), 'elements-pack-local-'));
  try {
    const release = buildElementsPackage(root, workspace, { allowDirty: true, ...options });
    const [asset] = release.assets;
    assert.ok(asset, 'Local package build must emit a tarball asset');
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(resolveReleaseAssetPath(workspace, asset), target);
    return { ...asset, path: target };
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === import.meta.filename) {
  const args = process.argv.slice(2);
  assert.equal(args[0], '--local', 'Usage: elements-package.mts --local [DESTINATION_TGZ] [--skip-build]');
  let skipBuild = false;
  let destinationArg: string | undefined;
  for (const arg of args.slice(1)) {
    if (arg === '--skip-build') {
      skipBuild = true;
      continue;
    }
    assert.ok(!arg.startsWith('-'), `Unknown flag: ${arg}`);
    assert.equal(destinationArg, undefined, 'Usage: elements-package.mts --local [DESTINATION_TGZ] [--skip-build]');
    destinationArg = arg;
  }

  const root = resolve(import.meta.dirname, '..');
  const destination = destinationArg
    ? resolve(process.cwd(), destinationArg)
    : resolve(root, '.tmp/mechane-elements-local.tgz');
  const asset = packLocalElementsPackage(root, destination, { skipBuild });
  console.log(`Packed ${asset.path} (${Math.round(asset.bytes / 1024)} KB, sha256:${asset.sha256})`);
}
