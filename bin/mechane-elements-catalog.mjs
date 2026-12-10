import { cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ignored = new Set(['a', 'an', 'and', 'are', 'build', 'for', 'in', 'of', 'on', 'page', 'the', 'to', 'with']);
const UNSAFE_SPECIFIER_RE = /^@mechane-ai\/elements\/(?:unsafe(?:\/|$)|charts\/plot(?:\/|$))/;
const UNSAFE_IMPORT_LINE_RE = /@mechane-ai\/elements\/(?:unsafe|charts\/plot)(?:\/|['"])/;
const IMPORT_SPECIFIER_RE = /from\s+['"]([^'"]+)['"]/;
const OWNER_HOST_PRIORITY = [
  'CollectionPage',
  'RecordPage',
  'WorkspacePage',
  'WorkbenchPage',
  'FocusPage',
  'Article',
  'MotionFigure',
  'AppShell',
];
const AUTHORING_PRIMITIVE_SPECIFIERS = new Set([
  '@mechane-ai/elements/charts/plot',
  '@mechane-ai/elements/charts/cells',
  '@mechane-ai/elements/charts/transforms',
  '@mechane-ai/elements/tokens',
  '@mechane-ai/elements/tokens.stylex',
  '@mechane-ai/elements/constants.stylex',
  '@mechane-ai/elements/csp',
  '@mechane-ai/elements/agent',
]);

/** The skills for an application that uses elements. The package also ships a skill for changing the library. */
const appSkills = [
  'use-elements',
  'review-elements',
  'upgrade-elements',
  'plan-lesson',
  'write-explainer',
  'review-explainer',
];

/**
 * @import {
 *   Catalog,
 *   CatalogLookupOptions,
 *   CatalogLookupResult,
 *   EnrichedExport,
 *   EnrichedRecipe,
 *   PublicExport,
 *   Recipe,
 *   SafetyTier,
 * } from './catalog.d.mts'
 */

/**
 * Extracts the first sentence of a description as a concise task summary.
 *
 * @param {string} description Recipe JSDoc description.
 * @param {string} fallback Fallback task label.
 * @returns {string} One-sentence task summary.
 */
function firstSentenceOf(description, fallback) {
  const trimmed = description.trim();

  if (trimmed.length === 0) {
    return fallback;
  }

  const periodIndex = trimmed.indexOf('.');

  return periodIndex > 0 ? trimmed.slice(0, periodIndex + 1) : trimmed;
}

/**
 * Checks whether an import line references a symbol by word boundary.
 *
 * @param {string} importLine Raw import statement line.
 * @param {string} symbol Symbol identifier to look for.
 * @returns {boolean} True when the import line mentions `symbol`.
 */
function importLineMentions(importLine, symbol) {
  return new RegExp(`\\b${symbol}\\b`).test(importLine);
}

/**
 * Extracts the module specifier from a single `import ... from '...'` line.
 *
 * @param {string} importLine Raw import statement line.
 * @returns {string | null} Module specifier or null.
 */
function extractSpecifier(importLine) {
  const match = IMPORT_SPECIFIER_RE.exec(importLine);

  return match?.[1] ?? null;
}

/**
 * Infers the primary owning host archetype for a recipe from its value imports.
 *
 * @param {Recipe} recipe Raw recipe record.
 * @returns {string} Primary owner host component name.
 */
function inferRecipeOwnerHost(recipe) {
  const valueImports = recipe.imports.filter((line) => !line.trimStart().startsWith('import type'));

  for (const host of OWNER_HOST_PRIORITY) {
    if (valueImports.some((line) => importLineMentions(line, host))) {
      return host;
    }
  }

  return 'WorkspacePage';
}

/**
 * Infers the preferred import specifier for a recipe based on its owner host.
 *
 * @param {Recipe} recipe Raw recipe record.
 * @param {string} ownerHost Resolved owner host component name.
 * @returns {string} Preferred `@mechane-ai/elements*` import specifier.
 */
function inferRecipePreferredImport(recipe, ownerHost) {
  const valueImports = recipe.imports.filter((line) => !line.trimStart().startsWith('import type'));
  const hostLine = valueImports.find((line) => importLineMentions(line, ownerHost));
  const hostSpec = hostLine === undefined ? null : extractSpecifier(hostLine);

  if (hostSpec !== null) {
    return hostSpec;
  }

  for (const line of valueImports) {
    const spec = extractSpecifier(line);

    if (spec !== null) {
      return spec;
    }
  }

  return '@mechane-ai/elements';
}

/**
 * Infers the owning host archetype for a public export based on its name and entry specifier.
 *
 * @param {string} name Exported symbol name.
 * @param {string} specifier Package entry specifier.
 * @returns {string} Owning host archetype name.
 */
function inferExportOwnerHost(name, specifier) {
  if (OWNER_HOST_PRIORITY.includes(name)) {
    return name;
  }

  if (UNSAFE_SPECIFIER_RE.test(specifier)) {
    return 'UnsafeEscapeHatch';
  }

  if (specifier === '@mechane-ai/elements/collections') {
    return 'CollectionPage';
  }

  if (
    specifier === '@mechane-ai/elements/article' ||
    specifier.startsWith('@mechane-ai/elements/lesson') ||
    specifier === '@mechane-ai/elements/scene' ||
    specifier === '@mechane-ai/elements/mdx'
  ) {
    return 'Article';
  }

  if (specifier === '@mechane-ai/elements/kits/research') {
    return 'MotionFigure';
  }

  return 'WorkspacePage';
}

/**
 * Enriches a catalog recipe with canonical metadata (`task`, `ownerHost`, `preferredImport`, `safetyTier`,
 * `canonicalRecipe`).
 *
 * @param {Recipe} recipe Raw catalog recipe.
 * @returns {EnrichedRecipe} Recipe with guaranteed canonical metadata fields.
 */
export function enrichRecipe(recipe) {
  /** @type {SafetyTier} */
  const safetyTier =
    recipe.safetyTier ?? (recipe.imports.some((line) => UNSAFE_IMPORT_LINE_RE.test(line)) ? 'unsafe' : 'safe');
  const ownerHost = recipe.ownerHost ?? inferRecipeOwnerHost(recipe);
  const preferredImport = recipe.preferredImport ?? inferRecipePreferredImport(recipe, ownerHost);
  const task = recipe.task ?? firstSentenceOf(recipe.description, recipe.title);
  const canonicalRecipe = recipe.canonicalRecipe ?? recipe.slug;

  return { ...recipe, task, ownerHost, preferredImport, safetyTier, canonicalRecipe };
}

/**
 * Enriches a catalog export entry with canonical metadata (`task`, `ownerHost`, `preferredImport`, `safetyTier`,
 * `canonicalRecipe`).
 *
 * @param {string} name Exported symbol name.
 * @param {string} specifier Package entry specifier.
 * @param {PublicExport} member Export descriptor from the catalog.
 * @param {ReadonlyArray<EnrichedRecipe>} recipes Enriched recipes used to resolve canonical recipes.
 * @returns {EnrichedExport} Export entry with guaranteed canonical metadata fields.
 */
export function enrichExport(name, specifier, member, recipes) {
  /** @type {SafetyTier} */
  const safetyTier = member.safetyTier ?? (UNSAFE_SPECIFIER_RE.test(specifier) ? 'unsafe' : 'safe');
  const ownerHost = member.ownerHost ?? inferExportOwnerHost(name, specifier);
  const preferredImport = member.preferredImport ?? specifier;
  const safeRecipes = recipes.filter((recipe) => recipe.safetyTier === 'safe');
  const matchingRecipe =
    safeRecipes.find((recipe) => recipe.imports.some((line) => importLineMentions(line, name))) ??
    safeRecipes.find((recipe) => recipe.preferredImport === specifier) ??
    safeRecipes.find((recipe) => recipe.ownerHost === ownerHost);
  const canonicalRecipe = member.canonicalRecipe ?? matchingRecipe?.slug ?? '';
  const task = member.task ?? matchingRecipe?.task ?? `Use ${name} from ${preferredImport}.`;

  return { name, specifier, ...member, task, ownerHost, preferredImport, safetyTier, canonicalRecipe };
}

/**
 * Replaces each application skill in the directory with the copy from the installed package.
 *
 * @param {Catalog} catalog The catalog built from the public package.
 * @param {string} directory The agent's skills directory, such as `.claude/skills`.
 */
function installSkills(catalog, directory) {
  const installed = appSkills.map((name) => {
    const target = resolve(directory, name);

    rmSync(target, { recursive: true, force: true });
    cpSync(fileURLToPath(new URL(`../skills/${name}`, import.meta.url)), target, { recursive: true });

    return join(directory, name);
  });

  return { package: catalog.package, version: catalog.version, installed };
}

const gitignore = 'node_modules\ndist\n';

/** Starter files kept under another name so the repository does not read them as its own, and the names they take. */
const renamedFiles = {
  'package.template.json': 'package.json',
  'tsconfig.template.json': 'tsconfig.json',
  'vite.config.template.txt': 'vite.config.ts',
};

/**
 * The package name an npm package may have, taken from the name of the directory it lives in.
 *
 * @param {string} directory The new project directory.
 */
function packageNameOf(directory) {
  const name = basename(directory)
    .toLowerCase()
    .replaceAll(/[^a-z0-9._-]+/g, '-')
    .replaceAll(/^[._-]+|-+$/g, '');

  return name === '' ? 'essay' : name;
}

/**
 * Copies the essay starter into a new directory and names the package after it. The starter pins this version of
 * elements, and the directory must not exist or must be empty.
 *
 * @param {Catalog} catalog The catalog built from the public package.
 * @param {string} directory The new project directory.
 */
function newEssay(catalog, directory) {
  const target = resolve(directory);

  if (existsSync(target) && readdirSync(target).length > 0) {
    throw new Error(`Choose a new or empty directory: ${directory} already has files.`);
  }

  cpSync(fileURLToPath(new URL('../templates/essay', import.meta.url)), target, { recursive: true });

  for (const [from, to] of Object.entries(renamedFiles)) {
    renameSync(join(target, from), join(target, to));
  }

  const name = packageNameOf(target);
  const manifest = join(target, 'package.json');

  writeFileSync(
    manifest,
    readFileSync(manifest, 'utf8')
      .replaceAll('__PACKAGE_NAME__', name)
      .replaceAll('__ELEMENTS_VERSION__', `^${catalog.version}`),
  );
  writeFileSync(join(target, '.gitignore'), gitignore);

  const written = readdirSync(target, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(target, join(entry.parentPath, entry.name)))
    .toSorted();

  return {
    package: catalog.package,
    version: catalog.version,
    name,
    directory: target,
    written,
    next: [
      `cd ${directory}`,
      'pnpm install',
      'pnpm dev',
      'pnpm skills',
      'Open /?view=sheet to read the beat sheet and its checks.',
    ],
  };
}

/**
 * Computes a deterministic rank for an export match so safe value exports outrank types and unsafe/authoring
 * primitives.
 *
 * @param {EnrichedExport} entry Enriched export match.
 * @param {string} normalizedQuery Lowercased query string.
 * @returns {number} Higher score means more canonical match.
 */
function rankExportMatch(entry, normalizedQuery) {
  let score = 0;

  if (entry.safetyTier === 'safe') {
    score += 100;
  }

  if (!AUTHORING_PRIMITIVE_SPECIFIERS.has(entry.specifier)) {
    score += 20;
  }

  if (entry.kind === 'value') {
    score += 10;
  }

  if (entry.name.toLowerCase() === normalizedQuery) {
    score += 50;
  } else if (entry.name.toLowerCase().startsWith(normalizedQuery)) {
    score += 15;
  }

  return score;
}

/**
 * Looks up recipes and public exports in the catalog. By default returns 1 canonical safest composition per query; pass
 * `{ all: true }` (CLI `--all`) to include alternatives and authoring/unsafe primitives.
 *
 * @param {Catalog} catalog The catalog built from the public package.
 * @param {string} query Normalized task or public export name.
 * @param {CatalogLookupOptions} [options] Lookup options.
 * @returns {CatalogLookupResult} Canonical (or full) catalog lookup result.
 */
export function lookup(catalog, query, options = {}) {
  const showAll = options.all === true;
  const normalizedQuery = query.trim().toLowerCase();
  const version = { package: catalog.package, version: catalog.version };
  const enrichedRecipes = catalog.recipes.map((recipe) => enrichRecipe(recipe));

  if (normalizedQuery.length === 0) {
    const visibleRecipes = showAll ? enrichedRecipes : enrichedRecipes.filter((recipe) => recipe.safetyTier === 'safe');

    if (!showAll) {
      return { ...version, recipes: visibleRecipes };
    }

    const allExports = Object.entries(catalog.entries).flatMap(([specifier, members]) =>
      Object.entries(members).map(([name, member]) => enrichExport(name, specifier, member, enrichedRecipes)),
    );

    return { ...version, recipes: visibleRecipes, exports: allExports };
  }

  const words = new Set(normalizedQuery.match(/[a-z0-9]+/g));
  const terms = [...words].filter((word) => !ignored.has(word));
  const matches = enrichedRecipes
    .map((recipe) => {
      const title = `${recipe.title} ${recipe.slug}`.toLowerCase();
      const details =
        `${recipe.description} ${recipe.task} ${recipe.ownerHost} ${recipe.imports.join(' ')}`.toLowerCase();
      const score = terms.reduce((sum, term) => sum + (title.includes(term) ? 3 : Number(details.includes(term))), 0);

      return { recipe, score };
    })
    .filter(({ score }) => score > 0)
    .toSorted((first, second) => {
      const firstSafe = first.recipe.safetyTier === 'safe' ? 1 : 0;
      const secondSafe = second.recipe.safetyTier === 'safe' ? 1 : 0;

      if (firstSafe !== secondSafe) {
        return secondSafe - firstSafe;
      }

      return second.score - first.score;
    });

  const matchingExports = Object.entries(catalog.entries)
    .flatMap(([specifier, members]) =>
      Object.entries(members)
        .filter(([name]) => name.toLowerCase().includes(normalizedQuery) || specifier.toLowerCase() === normalizedQuery)
        .map(([name, member]) => enrichExport(name, specifier, member, enrichedRecipes)),
    )
    .toSorted((first, second) => rankExportMatch(second, normalizedQuery) - rankExportMatch(first, normalizedQuery));

  const queryMentionsUnsafe = normalizedQuery.includes('unsafe');
  const safeCanonicalExports = matchingExports.filter(
    (entry) =>
      (queryMentionsUnsafe || entry.safetyTier === 'safe') && !AUTHORING_PRIMITIVE_SPECIFIERS.has(entry.specifier),
  );
  const selectedExports = showAll ? matchingExports : safeCanonicalExports.length > 0 ? [safeCanonicalExports[0]] : [];

  const best = matches[0]?.recipe;
  const selectedRecipes = showAll ? matches.map(({ recipe }) => recipe) : best !== undefined ? [best] : [];
  const alternativesAvailable = Math.max(0, matches.length - selectedRecipes.length);
  const exampleUrl = best !== undefined ? new URL(`../${best.path}`, import.meta.url) : null;
  const example = exampleUrl !== null && existsSync(exampleUrl) ? readFileSync(exampleUrl, 'utf8') : undefined;

  return {
    ...version,
    recipes: selectedRecipes,
    ...(best !== undefined && { recommended: best }),
    exports: selectedExports.filter((entry) => entry !== undefined),
    ...(alternativesAvailable > 0 && { alternativesAvailable }),
    ...(example !== undefined && { example }),
  };
}

const usage = [
  'Usage: mechane-elements-catalog [--all] [task or public export name]',
  '       mechane-elements-catalog --install-skills <directory>',
  '       mechane-elements-catalog --new-essay <directory>',
  '',
  'With a task, prints the single canonical safest recipe, primary export, and example as JSON.',
  'Pass --all (-a) to include alternative recipes and authoring/unsafe primitives.',
  'With --install-skills, copies the elements skills into an agent skills directory such as .claude/skills.',
  'With --new-essay, copies the explorable essay starter into a new or empty directory and prints what it wrote.',
].join('\n');

/** @param {Catalog} catalog The catalog built from the public package. */
export function runCatalog(catalog) {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      'all': { type: 'boolean', short: 'a', default: false },
      'help': { type: 'boolean', short: 'h', default: false },
      'install-skills': { type: 'string' },
      'new-essay': { type: 'string' },
    },
  });

  if (values.help) {
    process.stdout.write(`${usage}\n`);

    return;
  }

  const skills = values['install-skills'];
  const essay = values['new-essay'];

  if (skills !== undefined) {
    process.stdout.write(`${JSON.stringify(installSkills(catalog, skills), null, 2)}\n`);
  } else if (essay === undefined) {
    process.stdout.write(
      `${JSON.stringify(lookup(catalog, positionals.join(' ').trim().toLowerCase(), { all: values.all }), null, 2)}\n`,
    );
  } else {
    process.stdout.write(`${JSON.stringify(newEssay(catalog, essay), null, 2)}\n`);
  }
}
