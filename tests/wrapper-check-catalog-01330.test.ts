import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, test } from 'node:test';
import type { TestContext } from 'node:test';
import { lookupCatalog, projectCatalogForPackage, runCatalogCli } from '../bin/mechane-elements-catalog.mjs';
import type { Catalog } from '../bin/mechane-elements-catalog.mjs';
import { checkElementsPaths, runCheckCli } from '../bin/mechane-elements-check.mjs';

const FACADE_PACKAGE = '@softmax-universe/toolbox-ui';
const UPSTREAM_PACKAGE = '@mechane-ai/elements';

async function createFixtureProject(context: TestContext, files: Readonly<Record<string, string>>): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'mechane-wrapper-01330-'));

  context.after(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  for (const [name, content] of Object.entries(files)) {
    const target = join(directory, name);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, 'utf8');
  }

  return directory;
}

await describe('mechane-elements-check facade wrapper, forbidden packages, and authoring roots', async () => {
  await test('forbids upstream imports across value, alias, namespace, type, re-export, dynamic import, and require', async (context) => {
    const directory = await createFixtureProject(context, {
      'src/forbidden-forms.tsx': [
        "import { Button } from '@mechane-ai/elements';",
        "import { WorkspacePage as Page } from '@mechane-ai/elements/layout';",
        "import * as Collections from '@mechane-ai/elements/collections';",
        "import type { ButtonProps } from '@mechane-ai/elements';",
        "export { Metric } from '@mechane-ai/elements/charts';",
        "export * from '@mechane-ai/elements/forms';",
        "type Imported = import('@mechane-ai/elements/layout').WorkspacePageProps;",
        "export const lazy = () => import('@mechane-ai/elements/overlays');",
        "export const cjs = require('@mechane-ai/elements/feedback');",
        'export const _keep = [Button, Page, Collections] as unknown as [ButtonProps, Imported];',
      ].join('\n'),
    });

    const report = checkElementsPaths(['src/forbidden-forms.tsx'], {
      cwd: directory,
      packageName: FACADE_PACKAGE,
      forbiddenPackages: [UPSTREAM_PACKAGE],
    });
    const forbiddenErrors = report.errors.filter((err) => err.rule === 'mechane/forbidden-package');

    assert.equal(
      forbiddenErrors.length,
      9,
      `Expected 9 forbidden-package errors across all import/export/dynamic/require forms, got: ${JSON.stringify(forbiddenErrors)}`,
    );
    assert.ok(
      forbiddenErrors.every((err) => err.message.includes(FACADE_PACKAGE)),
      'Fix suggestions must recommend the configured facade package',
    );

    const beforeArgv = [...process.argv];
    const cli = runCheckCli(
      ['--package', FACADE_PACKAGE, '--forbid-package', UPSTREAM_PACKAGE, 'src/forbidden-forms.tsx'],
      { cwd: directory },
    );

    assert.deepEqual(process.argv, beforeArgv, 'runCheckCli must never mutate process.argv');
    assert.equal(cli.ok, false);
    assert.match(cli.output, /mechane\/forbidden-package/);
    assert.ok(cli.output.includes(FACADE_PACKAGE));
  });

  await test('recognizes facade package components, fix suggestions, and /unsafe accounting through --package', async (context) => {
    const directory = await createFixtureProject(context, {
      'src/facade-app.tsx': [
        "import '@softmax-universe/toolbox-ui/styles.css';",
        "import { UnsafePanel } from '@softmax-universe/toolbox-ui/unsafe';",
        "import { Plot } from '@softmax-universe/toolbox-ui/charts/plot';",
        "import { WorkspacePage } from '@softmax-universe/toolbox-ui/layout';",
        'export function App() {',
        '  return (',
        '    <WorkspacePage title="Demo">',
        '      <button type="button">Raw</button>',
        '      <UnsafePanel reason="Explicit migration escape hatch for legacy card">A</UnsafePanel>',
        '      <Plot />',
        '    </WorkspacePage>',
        '  );',
        '}',
      ].join('\n'),
    });

    const report = checkElementsPaths(['src/facade-app.tsx'], {
      cwd: directory,
      packageName: FACADE_PACKAGE,
      forbiddenPackages: [UPSTREAM_PACKAGE],
    });

    assert.equal(report.unsafeRefs.length, 2, 'Both /unsafe and /charts/plot through facade must count as unsafeRefs');
    assert.equal(
      report.errors.filter((err) => err.rule === 'mechane/forbidden-package').length,
      0,
      'Facade package imports must not trigger forbidden-package for upstream',
    );
    assert.equal(
      report.errors.filter((err) => err.rule === 'mechane/no-consumer-stylesheet').length,
      0,
      'Facade styles.css import must be approved',
    );

    const rawButtonError = report.errors.find((err) => err.rule === 'mechane/no-raw-html-controls');
    assert.ok(rawButtonError !== undefined);
    assert.ok(
      rawButtonError.message.includes(FACADE_PACKAGE),
      `Expected fix suggestion to mention ${FACADE_PACKAGE}, got: ${rawButtonError.message}`,
    );

    const unsafeErrors = report.errors.filter((err) => err.rule === 'mechane/no-unsafe-import');
    assert.equal(unsafeErrors.length, 2);
    assert.ok(unsafeErrors.every((err) => err.message.includes(`${FACADE_PACKAGE}/unsafe`)));

    // Delegated wrapper CLI with locked defaults
    const delegated = runCheckCli(['--max-unsafe=2', 'src/facade-app.tsx'], {
      cwd: directory,
      packageName: FACADE_PACKAGE,
      forbiddenPackages: [UPSTREAM_PACKAGE],
    });

    assert.equal(delegated.ok, false);
    assert.doesNotMatch(delegated.output, /mechane\/no-unsafe-import/);
    assert.match(delegated.output, /mechane\/no-raw-html-controls/);
  });

  await test('blocks /extend, /extend/*, and *.stylex in consumer apps even with allowUnsafe, and allows them only inside authoringRoots', async (context) => {
    const directory = await createFixtureProject(context, {
      'apps/web/src/App.tsx': [
        "import { defineSurface } from '@mechane-ai/elements/extend';",
        "import rules from '@mechane-ai/elements/extend/stylex-rules.json';",
        "import { defineCustom } from '@softmax-universe/toolbox-ui/extend';",
        "import { tokens } from '@mechane-ai/elements/tokens.stylex';",
        "import { constants } from '@mechane-ai/elements/constants.stylex';",
        "import { localTokens } from './local.stylex';",
        'export const values = [defineSurface, rules, defineCustom, tokens, constants, localTokens];',
      ].join('\n'),
      'packages/toolbox-ui/src/custom/CleanWidget.tsx': [
        "import * as stylex from '@stylexjs/stylex';",
        "import { Button } from '@ui-sdk/react';",
        "import { defineSurface } from '@mechane-ai/elements/extend';",
        "import { tokens } from '@mechane-ai/elements/tokens.stylex';",
        "import { constants } from '@mechane-ai/elements/constants.stylex';",
        'const styles = stylex.create({',
        '  root: { color: tokens.ink, padding: constants.space2 },',
        '});',
        'export const widgetSurface = defineSurface;',
        'export function CleanWidget() {',
        '  return <div {...stylex.props(styles.root)}><Button>Action</Button></div>;',
        '}',
      ].join('\n'),
      'packages/toolbox-ui/src/custom/ViolatingWidget.tsx': [
        "import * as stylex from '@stylexjs/stylex';",
        "import { defineSurface } from '@mechane-ai/elements/extend';",
        'const styles = stylex.create({',
        "  bad: { color: '#ff0000' },",
        '});',
        'export const surface = defineSurface;',
        'export function ViolatingWidget() {',
        '  return (',
        '    <div {...stylex.props(styles.bad)} className="override" style={{ margin: 4 }} xstyle={{}} data-mechane-hack="1">',
        '      Bad',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
      'packages/toolbox-ui/src/custom-sibling/Leak.tsx': [
        "import { defineSurface } from '@mechane-ai/elements/extend';",
        'export const leak = defineSurface;',
      ].join('\n'),
    });

    // Consumer app: ALL authoring imports fail even with allowUnsafe: true
    const appReport = checkElementsPaths(['apps/web/src/App.tsx'], {
      cwd: directory,
      packageName: FACADE_PACKAGE,
      allowUnsafe: true,
      authoringRoots: ['packages/toolbox-ui/src/custom'],
    });
    const authoringErrors = appReport.errors.filter((err) => err.rule === 'mechane/no-authoring-import-in-app');

    assert.equal(
      authoringErrors.length,
      6,
      `Expected all 6 authoring imports in consumer app to fail despite allowUnsafe: true, got: ${JSON.stringify(appReport.errors)}`,
    );

    // Prefix sibling directory must NOT match authoringRoots
    const siblingReport = checkElementsPaths(['packages/toolbox-ui/src/custom-sibling/Leak.tsx'], {
      cwd: directory,
      allowUnsafe: true,
      authoringRoots: ['packages/toolbox-ui/src/custom'],
    });

    assert.equal(
      siblingReport.errors.filter((err) => err.rule === 'mechane/no-authoring-import-in-app').length,
      1,
      'Sibling directory sharing a path prefix must not be treated as an authoring root',
    );

    // Clean widget inside explicit authoring root passes completely
    const cleanReport = checkElementsPaths(['packages/toolbox-ui/src/custom/CleanWidget.tsx'], {
      cwd: directory,
      authoringRoots: ['packages/toolbox-ui/src/custom'],
    });

    assert.deepEqual(
      cleanReport.errors,
      [],
      `Expected clean authoring widget to pass, got: ${JSON.stringify(cleanReport.errors)}`,
    );

    // Violating widget inside authoring root STILL enforces raw hex colors, className, xstyle, and reserved markers,
    // while exempting data-driven inline style and raw HTML controls for /extend component authoring.
    const badReport = checkElementsPaths(['packages/toolbox-ui/src/custom/ViolatingWidget.tsx'], {
      cwd: directory,
      authoringRoots: ['packages/toolbox-ui/src/custom'],
    });
    const rules = new Set(badReport.errors.map((err) => err.rule));

    assert.ok(
      rules.has('mechane/no-raw-hex-color'),
      `Expected no-raw-hex-color, got: ${JSON.stringify(badReport.errors)}`,
    );
    assert.ok(
      !rules.has('mechane/no-inline-style'),
      `Authoring roots must exempt data-driven inline style, got: ${JSON.stringify(badReport.errors)}`,
    );
    assert.ok(
      rules.has('mechane/no-style-override'),
      `Expected no-style-override, got: ${JSON.stringify(badReport.errors)}`,
    );
    assert.ok(
      rules.has('mechane/no-reserved-markers'),
      `Expected no-reserved-markers, got: ${JSON.stringify(badReport.errors)}`,
    );
    assert.ok(!rules.has('mechane/no-authoring-import-in-app'));
    assert.ok(!rules.has('mechane/no-consumer-style-authoring'));

    // CLI --authoring-root flag check
    const cliClean = runCheckCli(
      ['--authoring-root', 'packages/toolbox-ui/src/custom', 'packages/toolbox-ui/src/custom/CleanWidget.tsx'],
      { cwd: directory },
    );
    assert.equal(cliClean.ok, true, cliClean.output);
  });
});

await describe('mechane-elements-catalog projection, authoring classification, and wrapper CLI', async () => {
  const baseCatalog: Catalog = {
    package: UPSTREAM_PACKAGE,
    version: '0.133.0',
    recipes: [
      {
        slug: 'searchable-collection',
        title: 'Searchable Collection',
        description: 'Build a searchable collection view with @mechane-ai/elements notes intact.',
        path: 'recipes/searchable-collection.tsx',
        story: 'recipes-searchable-collection--example',
        imports: [
          "import { CollectionPage } from '@mechane-ai/elements/collections';",
          "import type { Column } from '@mechane-ai/elements/collections';",
        ],
        preferredImport: '@mechane-ai/elements/collections',
      },
    ],
    entries: {
      '@mechane-ai/elements/collections': {
        CollectionPage: {
          kind: 'value',
          declaration: 'dist/packages/collections/src/index.d.ts',
          preferredImport: '@mechane-ai/elements/collections',
          safetyTier: 'safe',
        },
      },
      '@mechane-ai/elements/extend': {
        defineSurface: {
          kind: 'value',
          declaration: 'dist/packages/extend/src/index.d.ts',
          task: 'Author a custom surface token for a design system package.',
        },
      },
    },
  };

  await test('projects module specifiers cleanly and marks /extend as authoring-only', () => {
    const projected = projectCatalogForPackage(baseCatalog, FACADE_PACKAGE);

    assert.equal(projected.package, FACADE_PACKAGE);
    assert.ok(Object.hasOwn(projected.entries, `${FACADE_PACKAGE}/collections`));
    assert.ok(Object.hasOwn(projected.entries, `${FACADE_PACKAGE}/extend`));
    assert.equal(Object.hasOwn(projected.entries, `${UPSTREAM_PACKAGE}/collections`), false);
    assert.equal(
      projected.entries[`${FACADE_PACKAGE}/collections`]?.['CollectionPage']?.preferredImport,
      `${FACADE_PACKAGE}/collections`,
    );
    assert.equal(
      projected.entries[`${FACADE_PACKAGE}/extend`]?.['defineSurface']?.safetyTier,
      'authoring',
      '/extend must be classified as authoring, never safe',
    );
    assert.deepEqual(projected.recipes[0]?.imports, [
      `import { CollectionPage } from '${FACADE_PACKAGE}/collections';`,
      `import type { Column } from '${FACADE_PACKAGE}/collections';`,
    ]);
    assert.equal(
      projected.recipes[0]?.description,
      baseCatalog.recipes[0]?.description,
      'Prose descriptions must not undergo blind global text replacement',
    );

    // Default lookup must NEVER recommend /extend minting functions (upstream or projected)
    assert.equal(lookupCatalog(baseCatalog, 'defineSurface').exports?.length ?? 0, 0);
    assert.equal(lookupCatalog(projected, 'defineSurface').exports?.length ?? 0, 0);
    assert.equal(lookupCatalog(baseCatalog, 'defineSurface', { packageName: FACADE_PACKAGE }).exports?.length ?? 0, 0);

    // --all lookup exposes /extend with safetyTier === 'authoring'
    const allExtend = lookupCatalog(baseCatalog, 'defineSurface', { all: true, packageName: FACADE_PACKAGE });
    const extendExport = allExtend.exports?.find((entry) => entry.name === 'defineSurface');

    assert.equal(extendExport?.specifier, `${FACADE_PACKAGE}/extend`);
    assert.equal(extendExport?.safetyTier, 'authoring');
    assert.equal(extendExport?.ownerHost, 'AuthoringSdk');
  });

  await test('CLI supports --package, --catalog, and --package-root and rewrites only import/export specifiers in examples', async (context) => {
    const directory = await createFixtureProject(context, {
      'custom-catalog.json': `${JSON.stringify(baseCatalog, null, 2)}\n`,
      'custom-root/recipes/searchable-collection.tsx': [
        '// Example comment mentioning @mechane-ai/elements in prose.',
        "import { CollectionPage } from '@mechane-ai/elements/collections';",
        'export function SearchableCollection() {',
        '  const note = "Keep literal @mechane-ai/elements string untouched";',
        '  return <CollectionPage title={note} />;',
        '}',
      ].join('\n'),
    });

    const beforeArgv = [...process.argv];
    const cli = runCatalogCli(
      ['--package', FACADE_PACKAGE, '--catalog', 'custom-catalog.json', '--package-root', 'custom-root', 'collection'],
      { cwd: directory },
    );

    assert.deepEqual(process.argv, beforeArgv, 'runCatalogCli must never mutate process.argv');
    assert.equal(cli.ok, true, cli.output);

    const parsed = JSON.parse(cli.output) as {
      readonly package: string;
      readonly recommended?: { readonly preferredImport: string; readonly imports: ReadonlyArray<string> };
      readonly exports?: ReadonlyArray<{ readonly specifier: string }>;
      readonly example?: string;
    };

    assert.equal(parsed.package, FACADE_PACKAGE);
    assert.equal(parsed.recommended?.preferredImport, `${FACADE_PACKAGE}/collections`);
    assert.equal(parsed.exports?.[0]?.specifier, `${FACADE_PACKAGE}/collections`);
    assert.ok(parsed.example !== undefined, 'Expected example loaded from --package-root');
    assert.ok(
      parsed.example.includes(`import { CollectionPage } from '${FACADE_PACKAGE}/collections';`),
      'Import statement specifier in example must be projected',
    );
    assert.ok(
      parsed.example.includes('// Example comment mentioning @mechane-ai/elements in prose.'),
      'Comments in example must NOT be blindly text-replaced',
    );
    assert.ok(
      parsed.example.includes('const note = "Keep literal @mechane-ai/elements string untouched";'),
      'Runtime string literals in example must NOT be blindly text-replaced',
    );
  });
});
