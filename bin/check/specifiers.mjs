import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, extname, isAbsolute, relative, resolve } from 'node:path';
import { APPROVED_STYLESHEET_IMPORT_RE } from './constants.mjs';

/**
 * Returns true when `specifier` matches `packageName` exactly or as a subpath (`packageName/...`).
 *
 * @param {string} specifier Module specifier string.
 * @param {string} packageName Package name to test against.
 * @returns {boolean} Whether `specifier` targets `packageName`.
 */
export function matchesPackageSpecifier(specifier, packageName) {
  return specifier === packageName || specifier.startsWith(`${packageName}/`);
}

/**
 * Extracts the subpath after `packageName/` (`''` for root package match) or `null` when not matching.
 *
 * @param {string} specifier Module specifier string.
 * @param {string} packageName Package name to test against.
 * @returns {string | null} Subpath without leading slash, `''` for exact match, or `null`.
 */
export function packageSubpath(specifier, packageName) {
  if (specifier === packageName) {
    return '';
  }

  const prefix = `${packageName}/`;

  return specifier.startsWith(prefix) ? specifier.slice(prefix.length) : null;
}

/**
 * Returns true if `specifier` targets any registered elements-compatible package.
 *
 * @param {string} specifier Module specifier string.
 * @param {ReadonlyArray<string>} elementsPackages Registered elements package names.
 * @returns {boolean} True when `specifier` belongs to an elements-compatible package.
 */
export function isElementsSpecifier(specifier, elementsPackages) {
  const clean = specifier.split('?')[0] ?? specifier;

  return elementsPackages.some((pkg) => matchesPackageSpecifier(clean, pkg));
}

/**
 * Returns true if `specifier` targets `/unsafe`, `/unsafe/*`, `/charts/plot`, or `/charts/plot/*` on any registered
 * elements-compatible package.
 *
 * @param {string} specifier Module specifier string.
 * @param {ReadonlyArray<string>} elementsPackages Registered elements package names.
 * @returns {boolean} True when `specifier` is an unsafe escape hatch import.
 */
export function isUnsafeSpecifier(specifier, elementsPackages) {
  const clean = specifier.split('?')[0] ?? specifier;

  for (const pkg of elementsPackages) {
    const sub = packageSubpath(clean, pkg);

    if (
      sub !== null &&
      (sub === 'unsafe' || sub.startsWith('unsafe/') || sub === 'charts/plot' || sub.startsWith('charts/plot/'))
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Returns true if `specifier` is an authoring-only import (`/extend`, `/extend/*`, or `*.stylex`).
 *
 * @param {string} specifier Module specifier string.
 * @param {ReadonlyArray<string>} elementsPackages Registered elements package names.
 * @returns {boolean} True when `specifier` is restricted to explicit authoring roots.
 */
export function isAuthoringOnlySpecifier(specifier, elementsPackages) {
  const clean = specifier.split('?')[0] ?? specifier;

  if (clean.endsWith('.stylex') || /\.stylex\.[cm]?[jt]sx?$/i.test(clean)) {
    return true;
  }

  for (const pkg of elementsPackages) {
    const sub = packageSubpath(clean, pkg);

    if (sub === 'extend' || (sub !== null && sub.startsWith('extend/'))) {
      return true;
    }
  }

  return false;
}

/**
 * Returns the first configured forbidden package matched by `specifier`, or `null` if allowed.
 *
 * @param {string} specifier Module specifier string.
 * @param {ReadonlyArray<string>} forbiddenPackages Configured forbidden package names.
 * @returns {string | null} Matched forbidden package name or null.
 */
export function matchedForbiddenPackage(specifier, forbiddenPackages) {
  const clean = specifier.split('?')[0] ?? specifier;

  for (const pkg of forbiddenPackages) {
    if (matchesPackageSpecifier(clean, pkg)) {
      return pkg;
    }
  }

  return null;
}

/**
 * Returns true if `specifier` is an approved package stylesheet entrypoint (`<pkg>/styles.css`).
 *
 * @param {string} specifier Stylesheet specifier or href.
 * @param {ReadonlyArray<string>} elementsPackages Registered elements package names.
 * @returns {boolean} True when the stylesheet specifier is approved.
 */
export function isApprovedStylesheetSpecifier(specifier, elementsPackages) {
  const clean = specifier.split('?')[0] ?? specifier;

  return APPROVED_STYLESHEET_IMPORT_RE.test(clean) || elementsPackages.some((pkg) => clean === `${pkg}/styles.css`);
}

/**
 * Resolves a path to its canonical real path when it exists on disk, falling back to `resolve(...)`.
 *
 * @param {string} targetPath Path to canonicalize.
 * @returns {string} Canonical absolute path.
 */
export function canonicalPath(targetPath) {
  const abs = resolve(targetPath);

  if (!existsSync(abs)) {
    return abs;
  }

  try {
    return realpathSync(abs);
  } catch {
    return abs;
  }
}

/**
 * Returns true if `filePath` resides strictly inside at least one configured authoring root directory.
 *
 * @param {string} filePath Absolute file path.
 * @param {ReadonlyArray<string>} authoringRoots Canonical absolute authoring root directories.
 * @returns {boolean} True when `filePath` is inside a configured authoring root.
 */
export function isInAuthoringRoot(filePath, authoringRoots) {
  if (authoringRoots.length === 0) {
    return false;
  }

  const canonicalFile = canonicalPath(filePath);

  return authoringRoots.some((rootDir) => {
    const rel = relative(rootDir, canonicalFile);

    return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
  });
}

/**
 * Deduplicates and normalizes an array of non-empty strings.
 *
 * @param {ReadonlyArray<string> | undefined} values Raw string list.
 * @returns {ReadonlyArray<string>} Unique trimmed non-empty strings.
 */
export function uniqueStrings(values) {
  if (values === undefined || values.length === 0) {
    return [];
  }

  /** @type {Set<string>} */
  const seen = new Set();

  for (const raw of values) {
    const trimmed = raw.trim();

    if (trimmed.length > 0) {
      seen.add(trimmed);
    }
  }

  return [...seen];
}

/**
 * Returns true if the path belongs to `@mechane-ai/elements` internal package source.
 *
 * @param {string} filePath Absolute file path.
 * @returns {boolean} Whether the file is internal elements implementation source.
 */
export function isInternalElementsPath(filePath) {
  const normalized = filePath.replaceAll('\\', '/');

  return (
    normalized.includes('/packages/browser/elements/packages/') ||
    normalized.includes('/mechane-elements-factory/packages/') ||
    normalized.includes('/node_modules/@mechane-ai/elements/')
  );
}

/**
 * Returns true if a CSS file only contains `@layer` declarations and approved package `@import` directives.
 *
 * @param {string} source CSS file text.
 * @param {ReadonlyArray<string>} elementsPackages Registered elements package names.
 * @returns {boolean} True when the stylesheet contains no consumer-authored CSS rules.
 */
export function isPureElementsStylesheetEntry(source, elementsPackages) {
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const statements = withoutComments
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (statements.length === 0) {
    return true;
  }

  return statements.every((stmt) => {
    if (/^@layer\s+[a-z0-9_,\s-]+$/i.test(stmt)) {
      return true;
    }

    const importMatch = /^@import\s+(?:url\(\s*)?['"]([^'"]+)['"]\s*\)?$/i.exec(stmt);

    return importMatch !== null && isApprovedStylesheetSpecifier(importMatch[1] ?? '', elementsPackages);
  });
}

/**
 * Returns true when a relative `.css` import points to a pure elements stylesheet entrypoint.
 *
 * @param {string} filePath Importer file path.
 * @param {string} specifier Relative CSS specifier.
 * @param {ReadonlyArray<string>} elementsPackages Registered elements package names.
 * @returns {boolean} Whether the local CSS file is a pure approved stylesheet entry.
 */
export function isApprovedLocalStylesheetImport(filePath, specifier, elementsPackages) {
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
    return false;
  }

  const cleanSpecifier = specifier.split('?')[0] ?? specifier;

  if (extname(cleanSpecifier).toLowerCase() !== '.css') {
    return false;
  }

  const resolvedPath = resolve(dirname(filePath), cleanSpecifier);

  if (!existsSync(resolvedPath) || !statSync(resolvedPath).isFile()) {
    return false;
  }

  return isPureElementsStylesheetEntry(readFileSync(resolvedPath, 'utf8'), elementsPackages);
}
