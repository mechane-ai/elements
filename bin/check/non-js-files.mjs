import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { lineOf } from './ast-utils.mjs';
import { EXTENSIONS, HTML_EXTENSIONS, IGNORED_DIRS, STYLESHEET_EXTENSIONS } from './constants.mjs';
import { isApprovedStylesheetSpecifier, isInternalElementsPath, isPureElementsStylesheetEntry } from './specifiers.mjs';

/**
 * @typedef {{ readonly file: string; readonly line: number; readonly rule: string; readonly message: string }} CheckError
 *
 * @typedef {{ readonly file: string; readonly line: number }} UnsafeRef
 *
 * @typedef {{
 *   readonly cwd: string;
 *   readonly displayPackage: string;
 *   readonly elementsPackages: ReadonlyArray<string>;
 *   readonly forbiddenPackages: ReadonlyArray<string>;
 *   readonly authoringRoots: ReadonlyArray<string>;
 * }} CheckConfig
 */

/**
 * Checks a consumer stylesheet file.
 *
 * @param {string} filePath Absolute file path.
 * @param {CheckConfig} config Resolved check configuration.
 * @returns {{ readonly errors: ReadonlyArray<CheckError>; readonly unsafeRefs: ReadonlyArray<UnsafeRef> }} Findings.
 */
export function checkStylesheetFile(filePath, config) {
  const rel = relative(config.cwd, filePath);

  if (isInternalElementsPath(filePath)) {
    return { errors: [], unsafeRefs: [] };
  }

  const source = readFileSync(filePath, 'utf8');

  if (extname(filePath).toLowerCase() === '.css' && isPureElementsStylesheetEntry(source, config.elementsPackages)) {
    return { errors: [], unsafeRefs: [] };
  }

  return {
    errors: [
      {
        file: rel,
        line: 1,
        rule: 'mechane/no-consumer-stylesheet',
        message: `Application-authored stylesheets are forbidden in ${config.displayPackage} apps. Fix: Delete this stylesheet and compose ${config.displayPackage} surfaces directly (import "${config.displayPackage}/styles.css" once in your entrypoint).`,
      },
    ],
    unsafeRefs: [],
  };
}

/**
 * Checks a consumer HTML file.
 *
 * @param {string} filePath Absolute file path.
 * @param {CheckConfig} config Resolved check configuration.
 * @returns {{ readonly errors: ReadonlyArray<CheckError>; readonly unsafeRefs: ReadonlyArray<UnsafeRef> }} Findings.
 */
export function checkHtmlFile(filePath, config) {
  const rel = relative(config.cwd, filePath);

  if (isInternalElementsPath(filePath)) {
    return { errors: [], unsafeRefs: [] };
  }

  const source = readFileSync(filePath, 'utf8');
  /** @type {CheckError[]} */
  const errors = [];

  for (const match of source.matchAll(/<link\b[^>]*rel\s*=\s*['"]stylesheet['"][^>]*>/gi)) {
    const tag = match[0];
    const hrefMatch = /href\s*=\s*['"]([^'"]+)['"]/i.exec(tag);
    const href = hrefMatch?.[1] ?? '';

    if (
      href.startsWith('https://fonts.googleapis.com/') ||
      isApprovedStylesheetSpecifier(href, config.elementsPackages)
    ) {
      continue;
    }

    errors.push({
      file: rel,
      line: lineOf(source, match.index ?? 0),
      rule: 'mechane/no-consumer-stylesheet',
      message: `Avoid external/local <link rel="stylesheet" href="${href}"> in consumer HTML. Fix: Import "${config.displayPackage}/styles.css" in your JS entrypoint instead.`,
    });
  }

  for (const match of source.matchAll(/<style\b[^>]*>/gi)) {
    errors.push({
      file: rel,
      line: lineOf(source, match.index ?? 0),
      rule: 'mechane/no-style-injection',
      message: `Avoid inline <style> blocks in consumer HTML. Fix: Remove <style> and let ${config.displayPackage} own application styling.`,
    });
  }

  return { errors, unsafeRefs: [] };
}

/**
 * Collects source, stylesheet, and HTML files under a file or directory path.
 *
 * @param {string} targetPath File or directory path to traverse.
 * @returns {ReadonlyArray<string>} Absolute paths to scannable files under targetPath.
 */
export function collectFiles(targetPath) {
  const full = resolve(targetPath);
  const stat = statSync(full);

  if (stat.isFile()) {
    const ext = extname(full).toLowerCase();
    const isScannable =
      (EXTENSIONS.has(ext) || STYLESHEET_EXTENSIONS.has(ext) || HTML_EXTENSIONS.has(ext)) &&
      !full.endsWith('.d.ts') &&
      !full.endsWith('.stories.tsx');

    return isScannable ? [full] : [];
  }

  return readdirSync(full, { withFileTypes: true }).flatMap((entry) => {
    if (IGNORED_DIRS.has(entry.name)) {
      return [];
    }

    const child = join(full, entry.name);

    if (entry.isDirectory()) {
      return collectFiles(child);
    }

    const ext = extname(entry.name).toLowerCase();
    const isScannable =
      (EXTENSIONS.has(ext) || STYLESHEET_EXTENSIONS.has(ext) || HTML_EXTENSIONS.has(ext)) &&
      !entry.name.endsWith('.d.ts') &&
      !entry.name.endsWith('.stories.tsx');

    return isScannable ? [child] : [];
  });
}
