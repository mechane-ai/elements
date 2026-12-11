import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { checkFile } from './check/check-file.mjs';
import { DECIMAL_RADIX, DEFAULT_ELEMENTS_PACKAGE, USAGE } from './check/constants.mjs';
import { collectFiles } from './check/non-js-files.mjs';
import { canonicalPath, uniqueStrings } from './check/specifiers.mjs';

/**
 * @typedef {import('./check/non-js-files.mjs').CheckConfig} CheckConfig
 *
 * @typedef {import('./check/non-js-files.mjs').CheckError} CheckError
 *
 * @typedef {import('./check/non-js-files.mjs').UnsafeRef} UnsafeRef
 *
 * @typedef {{
 *   readonly errors: ReadonlyArray<CheckError>;
 *   readonly unsafeRefs: ReadonlyArray<UnsafeRef>;
 *   readonly fileCount: number;
 * }} CheckReport
 */

/**
 * Checks the given source paths and returns a structured report.
 *
 * @param {ReadonlyArray<string>} scanPaths Files or directories to scan.
 * @param {{
 *   readonly cwd?: string;
 *   readonly allowUnsafe?: boolean;
 *   readonly maxUnsafe?: number;
 *   readonly packageName?: string;
 *   readonly forbiddenPackages?: ReadonlyArray<string>;
 *   readonly authoringRoots?: ReadonlyArray<string>;
 * }} [options] Scanner options.
 * @returns {CheckReport} Aggregated findings and checked file count.
 */
export function checkElementsPaths(scanPaths, options = {}) {
  const cwd = options.cwd ?? process.cwd();
  const allowUnsafe = options.allowUnsafe === true;
  const maxUnsafe = typeof options.maxUnsafe === 'number' ? options.maxUnsafe : undefined;
  const trimmedPackage = typeof options.packageName === 'string' ? options.packageName.trim() : '';
  const displayPackage = trimmedPackage.length > 0 ? trimmedPackage : DEFAULT_ELEMENTS_PACKAGE;
  const elementsPackages = uniqueStrings([
    DEFAULT_ELEMENTS_PACKAGE,
    ...(trimmedPackage.length > 0 ? [trimmedPackage] : []),
  ]);
  const forbiddenPackages = uniqueStrings(options.forbiddenPackages);
  const authoringRoots = uniqueStrings(options.authoringRoots).map((dir) => canonicalPath(resolve(cwd, dir)));

  /** @type {CheckConfig} */
  const config = { cwd, displayPackage, elementsPackages, forbiddenPackages, authoringRoots };
  const targets = scanPaths.length > 0 ? scanPaths : ['src'];
  const files = targets.flatMap((target) => collectFiles(resolve(cwd, target)));
  const results = files.map((file) => checkFile(file, config));
  const unsafeRefs = results.flatMap((result) => result.unsafeRefs);
  const exceedsUnsafeBudget =
    !allowUnsafe && (maxUnsafe === undefined ? unsafeRefs.length > 0 : unsafeRefs.length > maxUnsafe);
  const unsafeImportErrors = exceedsUnsafeBudget
    ? unsafeRefs.map((ref) => ({
        file: ref.file,
        line: ref.line,
        rule: 'mechane/no-unsafe-import',
        message:
          maxUnsafe === undefined
            ? `Import or re-export from ${displayPackage}/unsafe detected. Fix: Replace ${displayPackage}/unsafe imports with WorkspacePage, CollectionPage, RecordPage, or WorkbenchPage, or pass --max-unsafe=<N> during migration.`
            : `Unsafe import count (${unsafeRefs.length}) exceeds --max-unsafe=${maxUnsafe}. Fix: Migrate ${displayPackage}/unsafe usages to primary archetypes (WorkspacePage, CollectionPage, RecordPage, WorkbenchPage).`,
      }))
    : [];

  return {
    errors: [...results.flatMap((result) => result.errors), ...unsafeImportErrors],
    unsafeRefs,
    fileCount: files.length,
  };
}

/**
 * Parses the `--max-unsafe=<N>` CLI flag value into a non-negative integer or error message.
 *
 * @param {string | undefined} raw Raw CLI option value.
 * @returns {{ readonly value: number | undefined; readonly error: string | null }} Parsed integer or error text.
 */
function parseMaxUnsafeFlag(raw) {
  if (raw === undefined) {
    return { value: undefined, error: null };
  }

  if (!/^\d+$/.test(raw)) {
    return {
      value: undefined,
      error: `mechane-elements-check: --max-unsafe must be a non-negative integer (received "${raw}").\n`,
    };
  }

  return { value: Number.parseInt(raw, DECIMAL_RADIX), error: null };
}

/**
 * CLI entry point invoked by the generated `dist/mechane-elements-check.mjs` wrapper or downstream facade wrappers.
 * Never mutates `process.argv`.
 *
 * @param {ReadonlyArray<string>} [argv] Optional CLI argument vector (defaults to `process.argv.slice(2)`).
 * @param {{
 *   readonly cwd?: string;
 *   readonly allowUnsafe?: boolean;
 *   readonly maxUnsafe?: number;
 *   readonly packageName?: string;
 *   readonly forbiddenPackages?: ReadonlyArray<string>;
 *   readonly authoringRoots?: ReadonlyArray<string>;
 * }} [defaults] Optional default checker options (e.g. locked facade package and forbidden packages).
 * @returns {{ readonly ok: boolean; readonly output: string }} Pass status and formatted CLI output.
 */
export function runCheckCli(argv, defaults = {}) {
  let parsed;

  try {
    parsed = parseArgs({
      ...(argv !== undefined && { args: [...argv] }),
      allowPositionals: true,
      options: {
        'allow-unsafe': { type: 'boolean', default: false },
        'max-unsafe': { type: 'string' },
        'package': { type: 'string' },
        'forbid-package': { type: 'string', multiple: true },
        'authoring-root': { type: 'string', multiple: true },
        'help': { type: 'boolean', short: 'h', default: false },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    return { ok: false, output: `mechane-elements-check: ${message}\n` };
  }

  const { positionals, values } = parsed;

  if (values.help) {
    return { ok: true, output: `${USAGE}\n` };
  }

  const parsedMax = parseMaxUnsafeFlag(values['max-unsafe']);

  if (parsedMax.error !== null) {
    return { ok: false, output: parsedMax.error };
  }

  const maxUnsafe = parsedMax.value ?? defaults.maxUnsafe;
  const packageName = values.package ?? defaults.packageName;
  const forbiddenPackages = uniqueStrings([...(defaults.forbiddenPackages ?? []), ...(values['forbid-package'] ?? [])]);
  const authoringRoots = uniqueStrings([...(defaults.authoringRoots ?? []), ...(values['authoring-root'] ?? [])]);
  const report = checkElementsPaths(positionals, {
    ...(defaults.cwd !== undefined && { cwd: defaults.cwd }),
    allowUnsafe: values['allow-unsafe'] || defaults.allowUnsafe === true,
    ...(maxUnsafe !== undefined && { maxUnsafe }),
    ...(packageName !== undefined && { packageName }),
    ...(forbiddenPackages.length > 0 && { forbiddenPackages }),
    ...(authoringRoots.length > 0 && { authoringRoots }),
  });
  const budgetNote = maxUnsafe === undefined ? '' : ` (unsafe imports: ${report.unsafeRefs.length} / max ${maxUnsafe})`;

  if (report.errors.length > 0) {
    const lines = report.errors.map((err) => `${err.file}:${err.line}  error  ${err.rule}  ${err.message}`);
    const summary = `\nmechane-elements-check: ${report.errors.length} error(s) across ${report.fileCount} file(s)${budgetNote}.\n`;

    return { ok: false, output: `${lines.join('\n')}\n${summary}` };
  }

  const suffix =
    maxUnsafe === undefined
      ? report.unsafeRefs.length > 0
        ? `, ${report.unsafeRefs.length} /unsafe escape(s) allowed`
        : ''
      : `, unsafe imports: ${report.unsafeRefs.length} / max ${maxUnsafe}`;

  return { ok: true, output: `mechane-elements-check: passed (${report.fileCount} file(s) checked${suffix}).\n` };
}
