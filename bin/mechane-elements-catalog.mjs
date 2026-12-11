import { cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parseSync } from 'oxc-parser';

const DEFAULT_ELEMENTS_PACKAGE = '@mechane-ai/elements';
const DEFAULT_PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ignored = new Set(['a', 'an', 'and', 'are', 'build', 'for', 'in', 'of', 'on', 'page', 'the', 'to', 'with']);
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
const AUTHORING_PRIMITIVE_SUBPATHS = new Set([
  'extend',
  'charts/plot',
  'charts/cells',
  'charts/transforms',
  'tokens',
  'tokens.stylex',
  'constants.stylex',
  'csp',
  'agent',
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
 *   CatalogCliOptions,
 *   CatalogCliResult,
 *   CatalogLookupOptions,
 *   CatalogLookupResult,
 *   EnrichedExport,
 *   EnrichedRecipe,
 *   PublicExport,
 *   Recipe,
 *   SafetyTier,
 * } from './mechane-elements-catalog.d.mts'
 */

/**
 * Extracts the subpath after `packageName/` (`''` for root package match) or `null` when not matching.
 *
 * @param {string} specifier Module specifier string.
 * @param {string} packageName Package name to test against.
 * @returns {string | null} Subpath without leading slash, `''` for exact match, or `null`.
 */
function packageSubpath(specifier, packageName) {
  if (specifier === packageName) {
    return '';
  }

  const prefix = `${packageName}/`;

  return specifier.startsWith(prefix) ? specifier.slice(prefix.length) : null;
}

/**
 * Extracts the matching subpath across a set of candidate elements-compatible package names.
 *
 * @param {string} specifier Module specifier string.
 * @param {ReadonlyArray<string>} packageNames Candidate elements package names.
 * @returns {string | null} Matched subpath or `null`.
 */
function matchingPackageSubpath(specifier, packageNames) {
  const clean = specifier.split('?')[0] ?? specifier;

  for (const pkg of packageNames) {
    const sub = packageSubpath(clean, pkg);

    if (sub !== null) {
      return sub;
    }
  }

  return null;
}

/**
 * Returns deduplicated elements-compatible package names to classify against.
 *
 * @param {ReadonlyArray<string> | undefined} packageNames Optional explicit package names.
 * @returns {ReadonlyArray<string>} Unique non-empty package names including `@mechane-ai/elements`.
 */
function normalizePackageNames(packageNames) {
  /** @type {Set<string>} */
  const seen = new Set([DEFAULT_ELEMENTS_PACKAGE]);

  if (packageNames !== undefined) {
    for (const raw of packageNames) {
      const trimmed = raw.trim();

      if (trimmed.length > 0) {
        seen.add(trimmed);
      }
    }
  }

  return [...seen];
}

/**
 * Returns true if `specifier` targets `/unsafe`, `/unsafe/*`, `/charts/plot`, or `/charts/plot/*`.
 *
 * @param {string} specifier Module specifier string.
 * @param {ReadonlyArray<string>} packageNames Candidate package names.
 * @returns {boolean} True when `specifier` is an unsafe escape hatch.
 */
function isUnsafeSpecifier(specifier, packageNames) {
  const sub = matchingPackageSubpath(specifier, packageNames);

  return (
    sub !== null &&
    (sub === 'unsafe' || sub.startsWith('unsafe/') || sub === 'charts/plot' || sub.startsWith('charts/plot/'))
  );
}

/**
 * Returns true if `specifier` targets `/extend`, `/extend/*`, or `*.stylex`.
 *
 * @param {string} specifier Module specifier string.
 * @param {ReadonlyArray<string>} packageNames Candidate package names.
 * @returns {boolean} True when `specifier` is an authoring-only SDK entry.
 */
function isExtendAuthoringSpecifier(specifier, packageNames) {
  const clean = specifier.split('?')[0] ?? specifier;

  if (clean.endsWith('.stylex') || /\.stylex\.[cm]?[jt]sx?$/i.test(clean)) {
    return true;
  }

  const sub = matchingPackageSubpath(clean, packageNames);

  return sub !== null && (sub === 'extend' || sub.startsWith('extend/'));
}

/**
 * Returns true if `specifier` is a low-level authoring primitive (never recommended by default to app authors).
 *
 * @param {string} specifier Module specifier string.
 * @param {ReadonlyArray<string>} packageNames Candidate package names.
 * @returns {boolean} True when `specifier` is an authoring primitive.
 */
function isAuthoringPrimitiveSpecifier(specifier, packageNames) {
  if (isExtendAuthoringSpecifier(specifier, packageNames)) {
    return true;
  }

  const sub = matchingPackageSubpath(specifier, packageNames);

  return sub !== null && AUTHORING_PRIMITIVE_SUBPATHS.has(sub);
}

/**
 * Projects a single module specifier from any source package name to `targetPackage` without regex interpolation.
 *
 * @param {string} specifier Original module specifier.
 * @param {ReadonlyArray<string>} sourcePackages Source package names to project from.
 * @param {string} targetPackage Destination facade package name.
 * @returns {string} Projected module specifier.
 */
function projectSpecifier(specifier, sourcePackages, targetPackage) {
  for (const sourcePackage of sourcePackages) {
    if (sourcePackage === targetPackage) {
      continue;
    }

    if (specifier === sourcePackage) {
      return targetPackage;
    }

    const prefix = `${sourcePackage}/`;

    if (specifier.startsWith(prefix)) {
      return `${targetPackage}/${specifier.slice(prefix.length)}`;
    }
  }

  return specifier;
}

/**
 * Rewrites ONLY static `import ... from '...'` and `export ... from '...'` module specifier string literals in TS/TSX
 * source code using `oxc-parser`, leaving prose, comments, and runtime strings untouched.
 *
 * @param {string} source TypeScript/TSX source text.
 * @param {ReadonlyArray<string>} sourcePackages Source package names to project from.
 * @param {string} targetPackage Destination facade package name.
 * @param {string} [filename] Virtual filename for `oxc-parser`.
 * @returns {string} Source text with projected import/export module specifiers.
 */
function projectModuleSpecifiersInCode(source, sourcePackages, targetPackage, filename = 'example.tsx') {
  const effectiveSources = sourcePackages.filter((pkg) => pkg !== targetPackage);

  if (effectiveSources.length === 0 || source.length === 0) {
    return source;
  }

  const parsed = parseSync(filename, source);
  /** @type {Array<{ readonly start: number; readonly end: number; readonly replacement: string }>} */
  const replacements = [];
  /** @type {Set<number>} */
  const seenStarts = new Set();

  /**
   * Queues a replacement for a moduleRequest string literal span when projection changes its value.
   *
   * @param {{ readonly value: string; readonly start: number; readonly end: number } | null} request Module request.
   */
  function visitRequest(request) {
    if (request === null || seenStarts.has(request.start)) {
      return;
    }

    const projected = projectSpecifier(request.value, effectiveSources, targetPackage);

    if (projected === request.value) {
      return;
    }

    seenStarts.add(request.start);
    const raw = source.slice(request.start, request.end);
    const quote = raw.startsWith('"') ? '"' : "'";

    replacements.push({ start: request.start, end: request.end, replacement: `${quote}${projected}${quote}` });
  }

  for (const stmt of parsed.module.staticImports) {
    visitRequest(stmt.moduleRequest);
  }

  for (const stmt of parsed.module.staticExports) {
    for (const entry of stmt.entries) {
      visitRequest(entry.moduleRequest);
    }
  }

  if (replacements.length === 0) {
    return source;
  }

  replacements.sort((left, right) => right.start - left.start);
  let output = source;

  for (const { start, end, replacement } of replacements) {
    output = `${output.slice(0, start)}${replacement}${output.slice(end)}`;
  }

  return output;
}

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
  const escaped = symbol.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&');

  return new RegExp(`\\b${escaped}\\b`).test(importLine);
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
 * @param {string} defaultPackage Default package name when no value import matches.
 * @returns {string} Preferred import specifier.
 */
function inferRecipePreferredImport(recipe, ownerHost, defaultPackage) {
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

  return defaultPackage;
}

/**
 * Infers the owning host archetype for a public export based on its name and entry specifier.
 *
 * @param {string} name Exported symbol name.
 * @param {string} specifier Package entry specifier.
 * @param {ReadonlyArray<string>} packageNames Candidate elements package names.
 * @returns {string} Owning host archetype name.
 */
function inferExportOwnerHost(name, specifier, packageNames) {
  if (OWNER_HOST_PRIORITY.includes(name)) {
    return name;
  }

  if (isUnsafeSpecifier(specifier, packageNames)) {
    return 'UnsafeEscapeHatch';
  }

  if (isExtendAuthoringSpecifier(specifier, packageNames)) {
    return 'AuthoringSdk';
  }

  const sub = matchingPackageSubpath(specifier, packageNames);

  if (sub === 'collections') {
    return 'CollectionPage';
  }

  if (
    sub === 'article' ||
    sub === 'lesson' ||
    sub?.startsWith('lesson/') === true ||
    sub === 'scene' ||
    sub === 'mdx'
  ) {
    return 'Article';
  }

  if (sub === 'kits/research') {
    return 'MotionFigure';
  }

  return 'WorkspacePage';
}

/**
 * Infers the safety tier for an entry specifier (`authoring` for `/extend` & `*.stylex`, `unsafe` for `/unsafe` &
 * `/charts/plot`, `safe` otherwise).
 *
 * @param {string} specifier Module specifier string.
 * @param {ReadonlyArray<string>} packageNames Candidate elements package names.
 * @returns {SafetyTier} Inferred safety tier.
 */
function inferSpecifierSafetyTier(specifier, packageNames) {
  if (isExtendAuthoringSpecifier(specifier, packageNames)) {
    return 'authoring';
  }

  if (isUnsafeSpecifier(specifier, packageNames)) {
    return 'unsafe';
  }

  return 'safe';
}

/**
 * Enriches a catalog recipe with canonical metadata (`task`, `ownerHost`, `preferredImport`, `safetyTier`,
 * `canonicalRecipe`).
 *
 * @param {Recipe} recipe Raw catalog recipe.
 * @param {ReadonlyArray<string>} [packageNames] Optional elements-compatible package names.
 * @returns {EnrichedRecipe} Recipe with guaranteed canonical metadata fields.
 */
export function enrichRecipe(recipe, packageNames) {
  const knownPackages = normalizePackageNames(packageNames);
  const defaultPackage = packageNames?.[0] ?? DEFAULT_ELEMENTS_PACKAGE;
  const importedSpecifiers = recipe.imports.map((line) => extractSpecifier(line)).filter((spec) => spec !== null);

  /** @type {SafetyTier} */
  let inferredTier = 'safe';

  if (importedSpecifiers.some((spec) => isExtendAuthoringSpecifier(spec, knownPackages))) {
    inferredTier = 'authoring';
  } else if (importedSpecifiers.some((spec) => isUnsafeSpecifier(spec, knownPackages))) {
    inferredTier = 'unsafe';
  }

  const safetyTier = recipe.safetyTier ?? inferredTier;
  const ownerHost = recipe.ownerHost ?? inferRecipeOwnerHost(recipe);
  const preferredImport = recipe.preferredImport ?? inferRecipePreferredImport(recipe, ownerHost, defaultPackage);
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
 * @param {ReadonlyArray<string>} [packageNames] Optional elements-compatible package names.
 * @returns {EnrichedExport} Export entry with guaranteed canonical metadata fields.
 */
export function enrichExport(name, specifier, member, recipes, packageNames) {
  const knownPackages = normalizePackageNames(packageNames);
  const isExtend = isExtendAuthoringSpecifier(specifier, knownPackages);
  /** @type {SafetyTier} */
  const safetyTier = isExtend ? 'authoring' : (member.safetyTier ?? inferSpecifierSafetyTier(specifier, knownPackages));
  const ownerHost = member.ownerHost ?? inferExportOwnerHost(name, specifier, knownPackages);
  const preferredImport = member.preferredImport ?? specifier;
  const safeRecipes = recipes.filter((recipe) => recipe.safetyTier === 'safe');
  const matchingRecipe =
    safetyTier === 'authoring'
      ? undefined
      : (safeRecipes.find((recipe) => recipe.imports.some((line) => importLineMentions(line, name))) ??
        safeRecipes.find((recipe) => recipe.preferredImport === specifier) ??
        safeRecipes.find((recipe) => recipe.ownerHost === ownerHost));
  const canonicalRecipe = member.canonicalRecipe ?? matchingRecipe?.slug ?? '';
  const task = member.task ?? matchingRecipe?.task ?? `Use ${name} from ${preferredImport}.`;

  return { name, specifier, ...member, task, ownerHost, preferredImport, safetyTier, canonicalRecipe };
}

/**
 * Projects a catalog's structured module specifiers and recipe import statements to a facade package name (e.g.
 * `@softmax-universe/toolbox-ui`), preserving prose/descriptions without blind global string replacement and ensuring
 * `/extend` entries remain classified as `authoring`.
 *
 * @param {Catalog} catalog Source catalog.
 * @param {string} packageName Target facade package name.
 * @returns {Catalog} Projected catalog.
 */
export function projectCatalogForPackage(catalog, packageName) {
  const targetPackage = packageName.trim();

  if (targetPackage.length === 0) {
    throw new Error('Target package name must be a non-empty string.');
  }

  const sourcePackages = normalizePackageNames([catalog.package]);
  const projectedRecipes = catalog.recipes.map((recipe) => {
    const projectedImports = recipe.imports.map((line) =>
      projectModuleSpecifiersInCode(line, sourcePackages, targetPackage, `${recipe.slug}.tsx`),
    );
    const projectedPreferred =
      recipe.preferredImport !== undefined
        ? projectSpecifier(recipe.preferredImport, sourcePackages, targetPackage)
        : undefined;
    const importedSpecifiers = projectedImports.map((line) => extractSpecifier(line)).filter((spec) => spec !== null);
    const safetyTier =
      recipe.safetyTier ??
      (importedSpecifiers.some((spec) => isExtendAuthoringSpecifier(spec, [...sourcePackages, targetPackage]))
        ? 'authoring'
        : undefined);

    return {
      ...recipe,
      imports: projectedImports,
      ...(projectedPreferred !== undefined && { preferredImport: projectedPreferred }),
      ...(safetyTier !== undefined && { safetyTier }),
    };
  });

  /** @type {Record<string, Record<string, PublicExport>>} */
  const projectedEntries = {};

  for (const [specifier, members] of Object.entries(catalog.entries)) {
    const projectedSpecifier = projectSpecifier(specifier, sourcePackages, targetPackage);
    const isExtend = isExtendAuthoringSpecifier(specifier, sourcePackages);
    const targetMembers = projectedEntries[projectedSpecifier] ?? {};

    for (const [name, member] of Object.entries(members)) {
      const projectedPreferred =
        member.preferredImport !== undefined
          ? projectSpecifier(member.preferredImport, sourcePackages, targetPackage)
          : undefined;
      /** @type {SafetyTier | undefined} */
      const safetyTier = isExtend ? 'authoring' : member.safetyTier;
      const ownerHost = isExtend ? (member.ownerHost ?? 'AuthoringSdk') : member.ownerHost;

      targetMembers[name] = {
        ...member,
        ...(projectedPreferred !== undefined && { preferredImport: projectedPreferred }),
        ...(safetyTier !== undefined && { safetyTier }),
        ...(ownerHost !== undefined && { ownerHost }),
      };
    }

    projectedEntries[projectedSpecifier] = targetMembers;
  }

  return { package: targetPackage, version: catalog.version, recipes: projectedRecipes, entries: projectedEntries };
}

/**
 * Resolves a package-relative asset directory (`skills/<name>` or `templates/essay`), checking `packageRoot` first and
 * falling back to the upstream elements package root.
 *
 * @param {string} relativePath Relative path within a package root.
 * @param {string | undefined} packageRoot Optional configured package root.
 * @returns {string} Resolved absolute path.
 */
function resolvePackageAssetPath(relativePath, packageRoot) {
  if (packageRoot !== undefined) {
    const candidate = resolve(packageRoot, relativePath);

    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return resolve(DEFAULT_PACKAGE_ROOT, relativePath);
}

/**
 * Replaces each application skill in the directory with the copy from the installed package.
 *
 * @param {Catalog} catalog The catalog built from the public package.
 * @param {string} directory The agent's skills directory, such as `.claude/skills`.
 * @param {string} [packageRoot] Optional package root directory.
 */
function installSkills(catalog, directory, packageRoot) {
  const installed = appSkills.map((name) => {
    const target = resolve(directory, name);

    rmSync(target, { recursive: true, force: true });
    cpSync(resolvePackageAssetPath(`skills/${name}`, packageRoot), target, { recursive: true });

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
 * @param {string} [packageRoot] Optional package root directory.
 */
function newEssay(catalog, directory, packageRoot) {
  const target = resolve(directory);

  if (existsSync(target) && readdirSync(target).length > 0) {
    throw new Error(`Choose a new or empty directory: ${directory} already has files.`);
  }

  cpSync(resolvePackageAssetPath('templates/essay', packageRoot), target, { recursive: true });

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
 * @param {ReadonlyArray<string>} packageNames Candidate elements package names.
 * @returns {number} Higher score means more canonical match.
 */
function rankExportMatch(entry, normalizedQuery, packageNames) {
  let score = 0;

  if (entry.safetyTier === 'safe') {
    score += 100;
  }

  if (!isAuthoringPrimitiveSpecifier(entry.specifier, packageNames)) {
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
 * Reads a recipe example file from `packageRoot` (with fallback to the default elements package root) and projects its
 * import/export specifiers when targeting a facade package.
 *
 * @param {string} recipePath Package-relative recipe file path.
 * @param {string | undefined} packageRoot Optional configured root directory.
 * @param {ReadonlyArray<string>} sourcePackages Source package names to project from.
 * @param {string} targetPackage Target package name.
 * @returns {string | undefined} Example source code or undefined if not found.
 */
function readRecipeExample(recipePath, packageRoot, sourcePackages, targetPackage) {
  const candidates =
    packageRoot !== undefined
      ? [resolve(packageRoot, recipePath), resolve(DEFAULT_PACKAGE_ROOT, recipePath)]
      : [resolve(DEFAULT_PACKAGE_ROOT, recipePath)];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      const raw = readFileSync(candidate, 'utf8');

      return projectModuleSpecifiersInCode(raw, sourcePackages, targetPackage, recipePath);
    }
  }

  return undefined;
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
export function lookupCatalog(catalog, query, options = {}) {
  const requestedPackage = typeof options.packageName === 'string' ? options.packageName.trim() : '';
  const activeCatalog = requestedPackage.length > 0 ? projectCatalogForPackage(catalog, requestedPackage) : catalog;
  const knownPackages = normalizePackageNames([catalog.package, activeCatalog.package]);
  const showAll = options.all === true;
  const normalizedQuery = query.trim().toLowerCase();
  const version = { package: activeCatalog.package, version: activeCatalog.version };
  const enrichedRecipes = activeCatalog.recipes.map((recipe) =>
    enrichRecipe(recipe, [activeCatalog.package, ...knownPackages]),
  );

  if (normalizedQuery.length === 0) {
    const visibleRecipes = showAll ? enrichedRecipes : enrichedRecipes.filter((recipe) => recipe.safetyTier === 'safe');

    if (!showAll) {
      return { ...version, recipes: visibleRecipes };
    }

    const allExports = Object.entries(activeCatalog.entries).flatMap(([specifier, members]) =>
      Object.entries(members).map(([name, member]) =>
        enrichExport(name, specifier, member, enrichedRecipes, knownPackages),
      ),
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

  const matchingExports = Object.entries(activeCatalog.entries)
    .flatMap(([specifier, members]) =>
      Object.entries(members)
        .filter(([name]) => name.toLowerCase().includes(normalizedQuery) || specifier.toLowerCase() === normalizedQuery)
        .map(([name, member]) => enrichExport(name, specifier, member, enrichedRecipes, knownPackages)),
    )
    .toSorted(
      (first, second) =>
        rankExportMatch(second, normalizedQuery, knownPackages) -
        rankExportMatch(first, normalizedQuery, knownPackages),
    );

  const queryMentionsUnsafe = normalizedQuery.includes('unsafe');
  const safeCanonicalExports = matchingExports.filter(
    (entry) =>
      entry.safetyTier !== 'authoring' &&
      (queryMentionsUnsafe || entry.safetyTier === 'safe') &&
      !isAuthoringPrimitiveSpecifier(entry.specifier, knownPackages),
  );
  const selectedExports = showAll ? matchingExports : safeCanonicalExports.length > 0 ? [safeCanonicalExports[0]] : [];

  const safeMatches = matches.filter(({ recipe }) => recipe.safetyTier === 'safe');
  const best = showAll ? matches[0]?.recipe : safeMatches[0]?.recipe;
  const selectedRecipes = showAll ? matches.map(({ recipe }) => recipe) : best !== undefined ? [best] : [];
  const alternativesAvailable = Math.max(0, matches.length - selectedRecipes.length);
  const example =
    best !== undefined
      ? readRecipeExample(best.path, options.packageRoot, knownPackages, activeCatalog.package)
      : undefined;

  return {
    ...version,
    recipes: selectedRecipes,
    ...(best !== undefined && { recommended: best }),
    exports: selectedExports.filter((entry) => entry !== undefined),
    ...(alternativesAvailable > 0 && { alternativesAvailable }),
    ...(example !== undefined && { example }),
  };
}

/** Backwards-compatible alias for {@link lookupCatalog}. */
export const lookup = lookupCatalog;

const usage = [
  'Usage: mechane-elements-catalog [options] [task or public export name]',
  '       mechane-elements-catalog --install-skills <directory>',
  '       mechane-elements-catalog --new-essay <directory>',
  '',
  'With a task, prints the single canonical safest recipe, primary export, and example as JSON.',
  '',
  'Options:',
  '  -a, --all               Include alternative recipes and authoring/unsafe primitives',
  '  --package <name>        Project module specifiers and example imports to <name>',
  '  --catalog <path>        Load a custom or merged catalog JSON file',
  '  --package-root <dir>    Resolve recipe files, skills, and templates from <dir>',
  '  --install-skills <dir>  Copy the elements skills into an agent skills directory',
  '  --new-essay <dir>       Copy the explorable essay starter into a new or empty directory',
  '  -h, --help              Print this usage message',
].join('\n');

/**
 * Loads a catalog JSON file from disk.
 *
 * @param {string} catalogPath Absolute path to the catalog JSON file.
 * @returns {Catalog} Parsed catalog object.
 */
function readCatalogFile(catalogPath) {
  return JSON.parse(readFileSync(catalogPath, 'utf8'));
}

/**
 * Programmatic CLI runner for `mechane-elements-catalog` and downstream facade wrappers. Never mutates `process.argv`.
 *
 * @param {ReadonlyArray<string>} [argv] Optional CLI arguments (defaults to `process.argv.slice(2)`).
 * @param {CatalogCliOptions} [defaults] Optional default catalog, package projection, and package root.
 * @returns {CatalogCliResult} Exit status flag and formatted stdout/stderr text.
 */
export function runCatalogCli(argv, defaults = {}) {
  let parsed;

  try {
    parsed = parseArgs({
      ...(argv !== undefined && { args: [...argv] }),
      allowPositionals: true,
      options: {
        'all': { type: 'boolean', short: 'a', default: false },
        'help': { type: 'boolean', short: 'h', default: false },
        'install-skills': { type: 'string' },
        'new-essay': { type: 'string' },
        'package': { type: 'string' },
        'catalog': { type: 'string' },
        'package-root': { type: 'string' },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    return { ok: false, output: `mechane-elements-catalog: ${message}\n` };
  }

  const { positionals, values } = parsed;

  if (values.help) {
    return { ok: true, output: `${usage}\n` };
  }

  const cwd = defaults.cwd ?? process.cwd();
  const packageName = values.package ?? defaults.packageName;
  const packageRoot =
    values['package-root'] !== undefined
      ? resolve(cwd, values['package-root'])
      : defaults.packageRoot !== undefined
        ? resolve(cwd, defaults.packageRoot)
        : undefined;

  /** @type {Catalog} */
  let catalog;

  try {
    if (values.catalog !== undefined) {
      catalog = readCatalogFile(resolve(cwd, values.catalog));
    } else if (defaults.catalog !== undefined) {
      catalog = defaults.catalog;
    } else if (defaults.catalogPath !== undefined) {
      catalog = readCatalogFile(resolve(cwd, defaults.catalogPath));
    } else {
      catalog = readCatalogFile(resolve(DEFAULT_PACKAGE_ROOT, 'dist/catalog.json'));
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    return { ok: false, output: `mechane-elements-catalog: failed to load catalog: ${message}\n` };
  }

  const skills = values['install-skills'];
  const essay = values['new-essay'];

  try {
    if (skills !== undefined) {
      const targetCatalog = packageName !== undefined ? projectCatalogForPackage(catalog, packageName) : catalog;

      return { ok: true, output: `${JSON.stringify(installSkills(targetCatalog, skills, packageRoot), null, 2)}\n` };
    }

    if (essay !== undefined) {
      const targetCatalog = packageName !== undefined ? projectCatalogForPackage(catalog, packageName) : catalog;

      return { ok: true, output: `${JSON.stringify(newEssay(targetCatalog, essay, packageRoot), null, 2)}\n` };
    }

    const result = lookupCatalog(catalog, positionals.join(' ').trim().toLowerCase(), {
      all: values.all || defaults.all === true,
      ...(packageName !== undefined && { packageName }),
      ...(packageRoot !== undefined && { packageRoot }),
    });

    return { ok: true, output: `${JSON.stringify(result, null, 2)}\n` };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    return { ok: false, output: `mechane-elements-catalog: ${message}\n` };
  }
}

/**
 * Legacy CLI entry point invoked by the generated `dist/mechane-elements-catalog.mjs` wrapper.
 *
 * @param {Catalog} catalog The catalog built from the public package.
 * @param {ReadonlyArray<string>} [argv] Optional CLI arguments.
 * @param {Omit<CatalogCliOptions, 'catalog'>} [defaults] Optional default CLI options.
 */
export function runCatalog(catalog, argv, defaults = {}) {
  const result = runCatalogCli(argv, { ...defaults, catalog });

  (result.ok ? process.stdout : process.stderr).write(result.output);

  if (!result.ok) {
    process.exitCode = 1;
  }
}
