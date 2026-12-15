import assert from 'node:assert/strict';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Expression, ObjectProperty, Program } from 'oxc-parser';
import type { Catalog, PublicExport } from '../bin/mechane-elements-catalog.d.mts';
import { checkElementsPaths } from '../bin/mechane-elements-check.mjs';
import manifest from '../package.json' with { type: 'json' };
import { parseSource, publicEntries } from './catalog-source.mts';
import { decodeCatalog } from './schemas.mts';

const root = join(import.meta.dirname, '..');

type CanonicalExportRecommendation = Omit<PublicExport, 'kind' | 'declaration'>;

const CANONICAL_EXPORT_RECOMMENDATIONS: Readonly<
  Record<string, Readonly<Record<string, CanonicalExportRecommendation>>>
> = {
  '@mechane-ai/elements/layout': {
    MechaneApp: {
      task: 'Mount the canonical application root with ThemeProvider, Toaster, SkipLink, LoadingScope, coupled rail/sidebar areas, and document title coordination.',
      ownerHost: 'MechaneApp',
      preferredImport: '@mechane-ai/elements/layout',
      safetyTier: 'safe',
      canonicalRecipe: 'tabbed-workspace',
    },
    RecordPage: {
      task: 'Build a unified record detail page with bounded status, inline facts, detailsSurface properties, or tabbed closed surfaces.',
      ownerHost: 'RecordPage',
      preferredImport: '@mechane-ai/elements/layout',
      safetyTier: 'safe',
      canonicalRecipe: 'workspace-report',
    },
    WorkspacePage: {
      task: 'Build an analysis, report, or settings destination from closed Surface descriptors (single, tabs, or route-tabs).',
      ownerHost: 'WorkspacePage',
      preferredImport: '@mechane-ai/elements/layout',
      safetyTier: 'safe',
      canonicalRecipe: 'workspace-report',
    },
    WorkbenchPage: {
      task: 'Build a full-height interactive canvas, replay, or trace viewer with workbenchSurface and a closed-by-default resizable inspector rail.',
      ownerHost: 'WorkbenchPage',
      preferredImport: '@mechane-ai/elements/layout',
      safetyTier: 'safe',
      canonicalRecipe: 'session-timeline',
    },
    FocusPage: {
      task: 'Build a centered single-task page (sign-in, onboarding, focused form) from formSurface, readingSurface, or detailsSurface.',
      ownerHost: 'FocusPage',
      preferredImport: '@mechane-ai/elements/layout',
      safetyTier: 'safe',
      canonicalRecipe: 'consequential-form',
    },
    PaneLayout: {
      task: 'Arrange up to eight measured panes in nested splits and tab groups with a single tab bar on narrow screens.',
      ownerHost: 'WorkbenchPage',
      preferredImport: '@mechane-ai/elements/layout',
      safetyTier: 'safe',
    },
    paneLayoutSurface: {
      task: 'Compose closed surfaces inside a WorkbenchPage or workbenchSurface with resizable splits, tabs and automatic placeholders.',
      ownerHost: 'WorkbenchPage',
      preferredImport: '@mechane-ai/elements/layout',
      safetyTier: 'safe',
    },
    workbenchSurface: {
      task: 'Pair a primary paneLayoutSurface, viewportSurface, chartSurface, collectionSurface, readingSurface, or contentSurface with an optional closed-by-default resizable inspector rail.',
      ownerHost: 'WorkbenchPage',
      preferredImport: '@mechane-ai/elements/layout',
      safetyTier: 'safe',
      canonicalRecipe: 'session-timeline',
    },
    sectionsSurface: {
      task: 'Compose 2-3 closed leaf document surfaces vertically inside one WorkspacePage, RecordPage, or tab with automatic dividers and geometry-matched cold-start placeholders.',
      ownerHost: 'WorkspacePage',
      preferredImport: '@mechane-ai/elements/layout',
      safetyTier: 'safe',
      canonicalRecipe: 'workspace-report',
    },
  },
  '@mechane-ai/elements/collections': {
    CollectionPage: {
      task: 'Build a full-width collection index page using collectionSurface, typed tableColumns.*, atomic query state, and nullable rowAction.',
      ownerHost: 'CollectionPage',
      preferredImport: '@mechane-ai/elements/collections',
      safetyTier: 'safe',
      canonicalRecipe: 'searchable-collection',
    },
    collectionSurface: {
      task: 'Create a full-bleed opaque collection Surface with owned DataTable chrome, branded tableColumns.*, optional compact density, and automatic column-matched placeholders.',
      ownerHost: 'CollectionPage',
      preferredImport: '@mechane-ai/elements/collections',
      safetyTier: 'safe',
      canonicalRecipe: 'searchable-collection',
    },
    tableSectionsSurface: {
      task: 'Create a full-bleed opaque Surface stacking multiple titled, divider-separated DataTable sections (compact 38px rows, aligned primary columns, branded tableColumns.*, and whole-row actions) inside RecordPage, WorkspacePage, or CollectionPage.',
      ownerHost: 'RecordPage',
      preferredImport: '@mechane-ai/elements/collections',
      safetyTier: 'safe',
      canonicalRecipe: 'live-run-detail',
    },
    defineTableSection: {
      task: 'Type-check a single heterogeneous DataTable section entry for tableSectionsSurface with full per-section Row inference.',
      ownerHost: 'RecordPage',
      preferredImport: '@mechane-ai/elements/collections',
      safetyTier: 'safe',
      canonicalRecipe: 'live-run-detail',
    },
    detailsSurface: {
      task: 'Create an inset opaque detail Surface backed by detailItems.* with an optional collapsed-by-default rawPayload JsonViewer.',
      ownerHost: 'RecordPage',
      preferredImport: '@mechane-ai/elements/collections',
      safetyTier: 'safe',
      canonicalRecipe: 'workspace-report',
    },
  },
  '@mechane-ai/elements/charts': {
    chartSurface: {
      task: 'Create an inset opaque chart Surface for CurveChart, BarChart, LineChart, AreaChart, ScatterPlot, Histogram, BreakdownBar, TraceTimeline, or Matrix with automatic ChartPlaceholder.',
      ownerHost: 'WorkspacePage',
      preferredImport: '@mechane-ai/elements/charts',
      safetyTier: 'safe',
      canonicalRecipe: 'workspace-report',
    },
    matrixSurface: {
      task: 'Create an inset opaque heatmap/confusion Matrix Surface with automatic cellValues, axis/cell actions, and ChartPlaceholder.',
      ownerHost: 'WorkspacePage',
      preferredImport: '@mechane-ai/elements/charts',
      safetyTier: 'safe',
      canonicalRecipe: 'workspace-report',
    },
    statusMatrixSurface: {
      task: 'Create an inset opaque StatusMatrix Surface with paired sub-rows, compact density, diverging numeric scales, report metadata, and ChartPlaceholder.',
      ownerHost: 'RecordPage',
      preferredImport: '@mechane-ai/elements/charts/matrix',
      safetyTier: 'safe',
      canonicalRecipe: 'workspace-report',
    },
  },
  '@mechane-ai/elements/content': {
    contentSurface: {
      task: 'Create a closed opaque content Surface wrapping first-party /content viewers (code, diff, log, markdown, json, media) with geometry-matched cold-start placeholders.',
      ownerHost: 'RecordPage',
      preferredImport: '@mechane-ai/elements/content',
      safetyTier: 'safe',
      canonicalRecipe: 'workspace-report',
    },
    viewportSurface: {
      task: 'Create a bounded full-bleed viewport Surface for canvas, WebGL, media, or replay stages with ResizeObserver measurement, intrinsic flow, height-matched theater rail, below slot, and integrated playback controls.',
      ownerHost: 'WorkbenchPage',
      preferredImport: '@mechane-ai/elements/content',
      safetyTier: 'safe',
      canonicalRecipe: 'session-timeline',
    },
  },
  '@mechane-ai/elements/feedback': {
    runProgressSurface: {
      task: 'Create an inset opaque RunProgressMap Surface with tiles, packed grids, or cohorts and automatic sole-tab title coordination.',
      ownerHost: 'RecordPage',
      preferredImport: '@mechane-ai/elements/feedback',
      safetyTier: 'safe',
      canonicalRecipe: 'live-run-detail',
    },
    useReadAll: {
      task: 'Atomically combine multiple ReadState inputs into one resourceKey-scoped PageRead with last-complete-group retention and instant clear on forbidden.',
      ownerHost: 'WorkspacePage',
      preferredImport: '@mechane-ai/elements/feedback',
      safetyTier: 'safe',
      canonicalRecipe: 'workspace-report',
    },
  },
};

function isExtendAuthoringEntry(specifier: string): boolean {
  return specifier === '@mechane-ai/elements/extend' || specifier.startsWith('@mechane-ai/elements/extend/');
}

function applyCanonicalRecommendations(
  rawEntries: ReturnType<typeof publicEntries>,
): Record<string, Record<string, PublicExport>> {
  const enriched: Record<string, Record<string, PublicExport>> = {};

  for (const [specifier, members] of Object.entries(rawEntries)) {
    const overrides = CANONICAL_EXPORT_RECOMMENDATIONS[specifier];
    const isExtend = isExtendAuthoringEntry(specifier);
    const nextMembers: Record<string, PublicExport> = {};

    for (const [name, member] of Object.entries(members)) {
      const recommendation = overrides?.[name];
      const authoringDefaults: CanonicalExportRecommendation | undefined = isExtend
        ? { safetyTier: 'authoring', ownerHost: 'AuthoringSdk', preferredImport: specifier }
        : undefined;

      nextMembers[name] = {
        ...member,
        ...(authoringDefaults !== undefined && authoringDefaults),
        ...(recommendation !== undefined && recommendation),
      };
    }

    enriched[specifier] = nextMembers;
  }

  return enriched;
}

function unwrapOnce(node: Expression): Expression | undefined {
  if (node.type === 'TSSatisfiesExpression') {
    return node.expression;
  }
  if (node.type === 'TSAsExpression') {
    return node.expression;
  }
  if (node.type === 'ParenthesizedExpression') {
    return node.expression;
  }
  return undefined;
}

function unwrapExpression(node: Expression): Expression {
  let current = node;
  let next = unwrapOnce(current);
  while (next !== undefined) {
    current = next;
    next = unwrapOnce(current);
  }
  return current;
}

function propertyName(property: ObjectProperty): string | undefined {
  if (property.computed) {
    return undefined;
  }
  if (property.key.type === 'Identifier') {
    return property.key.name;
  }
  if (property.key.type === 'Literal' && typeof property.key.value === 'string') {
    return property.key.value;
  }
  return undefined;
}

function sanitizeId(value: string): string {
  return value
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-|-$/g, '');
}

function storyExportToId(exportName: string): string {
  return sanitizeId(exportName.replaceAll(/([a-z0-9])([A-Z])/g, '$1-$2'));
}

function findVariableInit(program: Program, bindingName: string): Expression | undefined {
  for (const statement of program.body) {
    if (statement.type === 'VariableDeclaration') {
      const match = statement.declarations.find(
        (declarator) => declarator.id.type === 'Identifier' && declarator.id.name === bindingName,
      );
      if (match?.init !== undefined && match.init !== null) {
        return unwrapExpression(match.init);
      }
    }
  }
  return undefined;
}

function findFirstStoryExport(program: Program): string | undefined {
  for (const statement of program.body) {
    if (statement.type === 'ExportNamedDeclaration' && statement.exportKind !== 'type') {
      if (statement.declaration?.type === 'VariableDeclaration') {
        const declarator = statement.declaration.declarations[0];
        if (declarator?.id.type === 'Identifier' && declarator.id.name !== '__namedExportsOrder') {
          return declarator.id.name;
        }
      } else if (
        statement.declaration?.type === 'FunctionDeclaration' &&
        statement.declaration.id?.name !== undefined &&
        statement.declaration.id.name !== '__namedExportsOrder'
      ) {
        return statement.declaration.id.name;
      }
    }
  }
  return undefined;
}

function defaultExportExpression(storyPath: string, program: Program): Expression {
  const defaultExport = program.body.find((node) => node.type === 'ExportDefaultDeclaration');
  assert.ok(defaultExport !== undefined, `Missing default Storybook meta export in ${storyPath}`);
  const declaration = defaultExport.declaration;
  if (declaration.type === 'FunctionDeclaration') {
    assert.fail(`Expected a Storybook meta object export in ${storyPath}`);
  }
  if (declaration.type === 'ClassDeclaration') {
    assert.fail(`Expected a Storybook meta object export in ${storyPath}`);
  }
  if (declaration.type === 'TSInterfaceDeclaration') {
    assert.fail(`Expected a Storybook meta object export in ${storyPath}`);
  }
  return unwrapExpression(declaration);
}

function resolveMetaTarget(storyPath: string, program: Program): Expression {
  const exported = defaultExportExpression(storyPath, program);
  if (exported.type !== 'Identifier') {
    return exported;
  }
  const initialized = findVariableInit(program, exported.name);
  assert.ok(initialized !== undefined, `Expected an object Storybook meta in ${storyPath}`);
  return initialized;
}

function readMetaTitle(properties: ReadonlyArray<ObjectProperty>): string | undefined {
  const property = properties.find((item) => propertyName(item) === 'title');
  if (property === undefined) {
    return undefined;
  }
  const value = unwrapExpression(property.value);
  if (value.type === 'Literal' && typeof value.value === 'string') {
    return value.value;
  }
  return undefined;
}

function readMetaComponent(properties: ReadonlyArray<ObjectProperty>): string | undefined {
  const property = properties.find((item) => propertyName(item) === 'component');
  if (property === undefined) {
    return undefined;
  }
  const value = unwrapExpression(property.value);
  if (value.type === 'Identifier') {
    return value.name;
  }
  return undefined;
}

function parseStoryMetadata(storyPath: string, program: Program) {
  const target = resolveMetaTarget(storyPath, program);
  assert.equal(target.type, 'ObjectExpression', `Expected an object Storybook meta in ${storyPath}`);

  const properties = target.properties.filter((property): property is ObjectProperty => property.type === 'Property');
  const metaTitle = readMetaTitle(properties);
  const metaComponent = readMetaComponent(properties);
  const firstStory = findFirstStoryExport(program);
  return { metaTitle, metaComponent, firstStory };
}

function recipe(file: string, entries: ReturnType<typeof publicEntries>) {
  const path = `recipes/${file}`;
  const { source, parsed } = parseSource(path);
  const slug = file.slice(0, -'.tsx'.length);
  const storyPath = `src/stories/recipes/${slug}.stories.tsx`;
  const story = parseStoryMetadata(storyPath, parseSource(storyPath).parsed.program);
  const component = parsed.program.body.find((node) => {
    if (node.type !== 'ExportNamedDeclaration' || node.declaration?.type !== 'FunctionDeclaration') {
      return false;
    }
    return node.declaration.id?.name === story.metaComponent;
  });
  assert.ok(component !== undefined, `Use the exported recipe component in the Storybook meta for ${path}`);
  const docs = parsed.comments.findLast((comment) => {
    const adjacent = source.slice(comment.end, component.start).trim() === '';
    return comment.end <= component.start && adjacent && comment.value.startsWith('*');
  });
  assert.ok(docs !== undefined, `Describe the task and constraints on the exported recipe in ${path}`);
  const description = docs.value
    .split('\n')
    .map((line) => line.trim().replace(/^\*\s?/, ''))
    .join(' ')
    .trim();
  const imports = parsed.module.staticImports
    .filter((statement) => statement.moduleRequest.value !== 'react')
    .map((statement) => {
      const specifier = statement.moduleRequest.value;
      assert.notEqual(
        specifier,
        '@mechane-ai/elements/unsafe',
        `Recipes must use primary archetypes, never @mechane-ai/elements/unsafe: ${path}`,
      );
      assert.ok(
        !isExtendAuthoringEntry(specifier),
        `Recipes must use primary archetypes, never authoring-only ${specifier}: ${path}`,
      );
      const members = entries[specifier];
      assert.ok(members !== undefined, `Use a public elements import in ${path}: ${specifier}`);
      for (const entry of statement.entries) {
        const name = entry.importName.name;
        assert.ok(name !== null && Object.hasOwn(members, name), `Unknown import ${name} in ${path}`);
      }
      return source.slice(statement.start, statement.end);
    });
  assert.ok(story.firstStory !== undefined, `Missing Storybook example for ${path}`);
  assert.ok(story.metaTitle !== undefined, `Name the Storybook example for ${path}`);
  const title = story.metaTitle.split('/').at(-1);
  assert.ok(title !== undefined, `Name the Storybook example for ${path}`);
  return {
    slug,
    title,
    description,
    path,
    story: `${sanitizeId(story.metaTitle)}--${storyExportToId(story.firstStory)}`,
    imports,
  };
}

function main(): void {
  const entries = applyCanonicalRecommendations(publicEntries());
  for (const members of Object.values(entries)) {
    for (const { declaration } of Object.values(members)) {
      assert.ok(existsSync(join(root, declaration)), `Missing public declaration ${declaration}`);
    }
  }
  const files = readdirSync(join(root, 'recipes'))
    .filter((file) => file.endsWith('.tsx'))
    .toSorted();
  const recipeCheck = checkElementsPaths(['recipes'], { cwd: root });
  assert.equal(
    recipeCheck.errors.length,
    0,
    `Recipes failed mechane-elements-check:\n${recipeCheck.errors.map((err) => `${err.file}:${err.line} ${err.rule}: ${err.message}`).join('\n')}`,
  );
  const recipes = files.map((file) => recipe(file, entries));
  const catalog = decodeCatalog({
    package: manifest.name,
    version: manifest.version,
    recipes,
    entries,
  }) satisfies Catalog;
  writeFileSync(join(root, 'dist/catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`);
  writeFileSync(
    join(root, 'dist/mechane-elements-catalog.mjs'),
    [
      '#!/usr/bin/env node',
      "import catalog from './catalog.json' with { type: 'json' };",
      "import { runCatalog } from '../bin/mechane-elements-catalog.mjs';",
      'runCatalog(catalog);',
      '',
    ].join('\n'),
    { mode: 0o755 },
  );
  writeFileSync(
    join(root, 'dist/mechane-elements-check.mjs'),
    [
      '#!/usr/bin/env node',
      "import { runCheckCli } from '../bin/mechane-elements-check.mjs';",
      'const result = runCheckCli();',
      '(result.ok ? process.stdout : process.stderr).write(result.output);',
      'if (!result.ok) { process.exit(1); }',
      '',
    ].join('\n'),
    { mode: 0o755 },
  );
}

main();
