import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { parseSync } from 'oxc-parser';

const EXTENSIONS = new Set(['.tsx', '.jsx', '.ts', '.mts', '.js', '.mjs', '.cjs']);
const STYLESHEET_EXTENSIONS = new Set(['.css', '.scss', '.sass', '.less', '.styl']);
const HTML_EXTENSIONS = new Set(['.html', '.htm']);
const JSX_EXTENSIONS = new Set(['.tsx', '.jsx']);
const IGNORED_DIRS = new Set(['node_modules', 'dist', 'build', '.git', '.wrangler', 'storybook-static']);
const APPROVED_STYLESHEET_IMPORT_RE = /^@(?:mechane-ai|softmax-universe)\/[a-z0-9-]+\/styles\.css$/i;
const STYLESHEET_SPECIFIER_RE = /\.(?:css|scss|sass|less|styl)(?:\?.*)?$/i;
const CONSUMER_STYLE_AUTHORING_PACKAGES = new Set([
  '@stylexjs/stylex',
  'styled-components',
  '@emotion/react',
  '@emotion/styled',
  '@linaria/core',
  '@vanilla-extract/css',
  'tailwindcss',
]);
const COMPOUND_AMPERSAND_LABEL_RE = /\S+\s+&\s+\S+/;
const CLOSED_PAGE_COMPONENTS = new Set(['WorkspacePage', 'RecordPage', 'CollectionPage', 'WorkbenchPage', 'FocusPage']);
const REMOVED_PAGE_PROPS = new Set(['content', 'items', 'bleed', 'metrics', 'hero', 'placeholder', 'aside', 'banner']);
const LEGACY_APP_SHELL_PROPS = new Set(['rail', 'sidebar', 'sidebarHeader', 'sidebarFooter', 'railFooter', 'footer']);
const SECTIONS_MAX = 2;
const SEGMENTED_ITEMS_MIN = 2;
const SEGMENTED_ITEMS_MAX = 4;
const UNSAFE_REASON_CHARS_MIN = 10;
const REFRESH_WORDS_MAX = 3;
const REFRESH_MODIFIER_WORDS_MIN = 2;
const DECIMAL_RADIX = 10;
const MAX_TABLE_COLUMNS = 7;
const MAX_METRIC_GRID_ITEMS = 5;
const MAX_TAB_LABEL_CHARS = 36;
const MAX_NAV_LABEL_CHARS = 28;
const MAX_COLUMN_LABEL_CHARS = 28;
const MAX_METRIC_DETAIL_CHARS = 48;
const MAX_EMPTY_STATE_BODY_CHARS = 160;
const MIN_COLUMN_ARRAY_MATCHES = 2;

const DEFAULT_ELEMENTS_PACKAGE = '@mechane-ai/elements';
const STYLEX_PACKAGE = '@stylexjs/stylex';
const STYLEX_COLOR_CALL_NAMES = new Set(['create', 'createTheme', 'defineVars']);
const HEX_COLOR_RE = /(?:^|[\s,(])#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})(?=$|[\s,);])/i;
const COLOR_JSX_ATTR_NAMES = new Set([
  'color',
  'fill',
  'stroke',
  'background',
  'backgroundColor',
  'borderColor',
  'stopColor',
  'floodColor',
  'lightingColor',
]);
const DESCRIPTOR_ARRAY_KEYS = new Set(['tabs', 'items', 'columns', 'filters', 'actions']);
const SYNC_LOCAL_ACTION_PROPS = new Set(['onSelect', 'onNavigate']);
const VISIBLE_LOADING_COPY_RE = /^(?:loading|checking|fetching|initializing)\b/i;
const RAW_JSON_TAB_RE = /^(?:raw\s+)?json$/i;
const HEX_HASH_OR_UUID_RE =
  /\b(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|(?=[0-9a-f]*\d)[0-9a-f]{7,})\b/i;
const METRIC_TEMPLATE_PATTERNS = [
  /^0\s+\/\s+0(?:\s*\([^)]*\))?$/,
  /^[+-]?0\s*%(?:\s*\(±\s*0\s*%?\))?$/,
  /^[+-]?0\s*±\s*0\s*%?$/,
  /^\$0(?:\s*\/\s*[a-z]+)?$/i,
  /^[+-]?0\s*(?:ms|µs|us|ns|s|min|hr|hrs|h|bps|kbps|mbps|gbps|kb|mb|gb|tb|tok\/s|req\/s|ops\/s|\/s|x)$/i,
];
const NARRATING_UI_COPY_RE =
  /\b(?:(?:click|select|tap|hover(?:\s+over)?)\s+(?:any|a)\s+(?:row|cell|bar|point|item|card|column|tab|node|entry)|auto-(?:revalidating|updating|refreshing|polling|syncing)|updates?\s+automatically\s+every|use\s+the\s+(?:filters?|search|controls?|buttons?|dropdown|tabs?)\s+(?:above|below|to))\b/i;
const VISIBLE_LOADING_PROPS = new Set([
  'title',
  'heading',
  'description',
  'detail',
  'caption',
  'empty',
  'filteredEmpty',
  'subtitle',
  'eyebrow',
]);
const NARRATING_COPY_PROPS = new Set(['caption', 'detail', 'description']);
const NARRATING_COPY_TEXT_COMPONENTS = new Set(['Muted', 'Text', 'p']);
const HEADER_BADGE_COMPONENTS = new Set(['Badge', 'Status']);
const PAGE_HEADER_HOST_COMPONENTS = new Set([
  'WorkspacePage',
  'CollectionPage',
  'RecordPage.View',
  'WorkbenchPage',
  'PageToolbar',
  'PageLayout',
  'UnsafePageLayout',
]);
const PAGE_HEADER_SLOTS = new Set(['status', 'meta', 'title', 'action', 'actions', 'leading', 'scopeControl']);
const TABLE_HOST_COMPONENTS = new Set(['DataTable', 'CollectionPage', 'CollectionSection', 'UnsafeDataTable']);
const NAV_TEXT_COMPONENTS = new Set(['NavigationLink', 'NavigationItem']);
const COLUMN_OBJECT_IDENTIFYING_KEYS = new Set(['cell', 'role', 'value']);

const FORBIDDEN_REFRESH_WORDS = new Set(['refresh', 'reload', 'refetch']);
const REFRESH_MODIFIER_WORDS = new Set(['force', 'manual', 'hard', 'full']);
const REFRESH_ICON_NAMES = new Set(['RefreshCw', 'RefreshCcw', 'RotateCw', 'RotateCcw']);
const ACTION_BUTTON_NAMES = new Set([
  'Button',
  'IconButton',
  'TextButton',
  'ToolbarAction',
  'UnsafeToolbarAction',
  'ConfirmButton',
  'MutationButton',
]);
const ACTION_OBJECT_KEYS = new Set(['onAction', 'onClick', 'onSelect', 'onConfirm', 'kind']);
const ACTION_PROP_NAMES = new Set(['action', 'actions', 'selectionActions', 'items']);
const ACTION_LABEL_KEYS = new Set(['label', 'aria-label', 'title']);
const UNSAFE_COMPOUND_ROOT_PARTS = new Set(['Root', 'Layout', 'Group']);
const STATIC_REASON_PROP_NAMES = new Set(['query', 'rowAction']);
const BLOCK_COMPONENT_NAMES = new Set([
  'PageSection',
  'UnsafePageSection',
  'CollectionSection',
  'ChartGrid',
  'MetricGrid',
  'SettingsSection',
  'DataTable',
  'Details',
]);
const DATA_SURFACE_NAMES = new Set([
  'DataTable',
  'UnsafeDataTable',
  'CollectionSection',
  'MetricGrid',
  'ChartGrid',
  'FigureGrid',
  'UnsafeFigureGrid',
  'Figure',
  'Details',
  'Timeline',
  'CardColumns',
  'LogViewer',
  'DiffViewer',
  'CodeBlock',
  'JsonViewer',
  'AreaChart',
  'BarChart',
  'CurveChart',
  'LineChart',
  'TimeSeriesChart',
  'SmallMultiples',
  'RunsChart',
  'RankedBars',
  'PipelineDiagram',
  'TreeDiagram',
  'Histogram',
  'BoxPlot',
  'ViolinPlot',
  'ECDF',
  'StripPlot',
  'Ridgeline',
  'ScatterPlot',
  'ScatterMatrix',
  'ContourPlot',
  'DensityMap',
  'EmbeddingMap',
  'ParallelCoordinates',
  'Matrix',
  'StatusMatrix',
  'AttentionMatrix',
  'ConfusionMatrix',
  'CorrelationMatrix',
  'RunProgressMap',
  'CalendarHeatmap',
  'AttributionGraph',
  'FlowDiagram',
  'RelationGraph',
  'Treemap',
  'Icicle',
  'EventStrip',
  'StreamTimeline',
  'TraceTimeline',
  'HorizonChart',
  'StepHistory',
  'Sparkline',
  'SlopeChart',
  'BumpChart',
  'BridgeChart',
  'Waterfall',
  'BulletBar',
  'DotPlot',
  'DumbbellPlot',
  'IntervalPlot',
  'BreakdownBar',
  'ImageAtlas',
  'ImageGrid',
  'TokenGrid',
  'TokenHeatmap',
]);
const PAGE_ARCHETYPE_NAMES = new Set([
  'WorkspacePage',
  'CollectionPage',
  'WorkbenchPage',
  'FocusPage',
  'RecordPage.View',
]);
const TRIVIAL_UNSAFE_REASONS = new Set(['todo', 'temp', 'legacy', 'custom', 'needed', 'wip', 'fixme', 'hack']);
const DUAL_CONTROLLED_PAIRS = [
  ['value', 'defaultValue'],
  ['open', 'defaultOpen'],
  ['checked', 'defaultChecked'],
  ['selectedId', 'defaultSelectedId'],
  ['activeTab', 'defaultActiveTab'],
  ['pressed', 'defaultPressed'],
  ['expanded', 'defaultExpanded'],
];
const PROSE_FIELD_NAMES = new Set(['notes', 'description', 'summary', 'message', 'details', 'reason', 'error']);
const COLUMN_OBJECT_KEYS = new Set(['id', 'label', 'cell', 'value']);
const RAW_HTML_CONTROL_TAGS = new Set(['button', 'table', 'select', 'input', 'textarea', 'dialog']);

/**
 * Returns the fix suggestion for a forbidden raw HTML control tag using the configured display package name.
 *
 * @param {string} rawTag Raw HTML tag name.
 * @param {string} displayPackage Package name to recommend in fix messages.
 * @returns {string} Actionable fix suggestion.
 */
function rawHtmlControlFix(rawTag, displayPackage) {
  switch (rawTag) {
    case 'button':
      return `Replace <button> with <Button>, <IconButton>, or <MutationButton> from ${displayPackage}.`;
    case 'table':
      return `Replace <table> with <CollectionPage>, <CollectionSection>, or <DataTable> from ${displayPackage}/collections.`;
    case 'select':
      return `Replace <select> with <SelectControl> or <Combobox> from ${displayPackage}/forms.`;
    case 'input':
      return `Replace <input> with <Input>, <Checkbox>, or <Switch> from ${displayPackage}/forms.`;
    case 'textarea':
      return `Replace <textarea> with <Textarea> from ${displayPackage}/forms.`;
    case 'dialog':
      return `Replace <dialog> with <Dialog> or <ConfirmDialog> from ${displayPackage}/overlays.`;
    default:
      return `Use the corresponding ${displayPackage} control instead.`;
  }
}
const TANSTACK_CACHE_PACKAGES = ['@tanstack/db', '@tanstack/query-core', '@tanstack/react-query'];
const FETCH_CALLEE_NAMES = new Set(['fetch', 'authFetch']);
const GLOBAL_FETCH_OBJECTS = new Set(['', 'globalThis', 'window', 'self']);
const UI_PAGE_OR_COMPONENT_DIR_RE = /(?:^|\/)(?:pages|components)\//;
const DATA_LAYER_DIR_RE = /(?:^|\/)(?:data|store|stores|client|api|sdk|services|lib|utils)\//;
const FUNCTION_NODE_TYPES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const SKIPPED_AST_KEYS = new Set(['loc', 'start', 'end']);
const ADHOC_LAYOUT_CLASS_RE = /^(?:[a-z0-9-]+:)*(?:max-w|px|py|p|mx|my|grid-cols|gap|space-y)-.+/;
const TEST_OR_STORY_RE = /(?:^|\/)(?:__tests__|stories)\/|\.(?:test|spec|stories)\.[cm]?[jt]sx?$/;

const USAGE = [
  'Usage: mechane-elements-check [options] [paths...]',
  '',
  'Scans TypeScript/JSX files for mechane elements grammar and architecture violations.',
  '',
  'Options:',
  '  --package <name>        Register an elements-compatible facade package and use it in fix suggestions',
  '  --forbid-package <name> Forbid importing <name> or <name>/* (repeatable)',
  '  --authoring-root <dir>  Allow StyleX, /extend, *.stylex, and @ui-sdk/* strictly inside <dir> (repeatable)',
  '  --allow-unsafe          Allow unlimited /unsafe imports during migration (never waives /extend or *.stylex)',
  '  --max-unsafe=<N>        Allow up to N /unsafe imports/re-exports (default: 0)',
  '  -h, --help              Print this usage message',
].join('\n');

/**
 * @typedef {{ readonly file: string; readonly line: number; readonly rule: string; readonly message: string }} CheckError
 *
 * @typedef {{ readonly file: string; readonly line: number }} UnsafeRef
 *
 * @typedef {{
 *   readonly errors: ReadonlyArray<CheckError>;
 *   readonly unsafeRefs: ReadonlyArray<UnsafeRef>;
 *   readonly fileCount: number;
 * }} CheckReport
 *
 * @typedef {Record<string, unknown>} AstNode
 *
 * @typedef {{
 *   readonly bodyOffsets: number[];
 *   readonly returnBranches: number[][];
 *   readonly activeBranch: number[] | null;
 * }} BlockScope
 *
 * @typedef {{ readonly canonical: string; readonly fromElements: boolean; readonly fromUnsafe: boolean }} ResolvedSymbol
 *
 * @typedef {{
 *   readonly cwd: string;
 *   readonly displayPackage: string;
 *   readonly elementsPackages: ReadonlyArray<string>;
 *   readonly forbiddenPackages: ReadonlyArray<string>;
 *   readonly authoringRoots: ReadonlyArray<string>;
 * }} CheckConfig
 *
 * @typedef {{
 *   readonly ancestors: ReadonlyArray<string>;
 *   readonly inActionProp: boolean;
 *   readonly inHeaderSlot: boolean;
 *   readonly inElementsJsx: boolean;
 *   readonly inElementsJsxProp: boolean;
 *   readonly blockScope: BlockScope;
 *   readonly shadowedLocals: ReadonlySet<string>;
 *   readonly symbolAliases: ReadonlyMap<string, ResolvedSymbol>;
 *   readonly varInits: ReadonlyMap<string, AstNode>;
 * }} WalkContext
 */

/**
 * Returns true when `specifier` matches `packageName` exactly or as a subpath (`packageName/...`).
 *
 * @param {string} specifier Module specifier string.
 * @param {string} packageName Package name to test against.
 * @returns {boolean} Whether `specifier` targets `packageName`.
 */
function matchesPackageSpecifier(specifier, packageName) {
  return specifier === packageName || specifier.startsWith(`${packageName}/`);
}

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
 * Returns true if `specifier` targets any registered elements-compatible package.
 *
 * @param {string} specifier Module specifier string.
 * @param {ReadonlyArray<string>} elementsPackages Registered elements package names.
 * @returns {boolean} True when `specifier` belongs to an elements-compatible package.
 */
function isElementsSpecifier(specifier, elementsPackages) {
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
function isUnsafeSpecifier(specifier, elementsPackages) {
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
function isAuthoringOnlySpecifier(specifier, elementsPackages) {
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
function matchedForbiddenPackage(specifier, forbiddenPackages) {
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
function isApprovedStylesheetSpecifier(specifier, elementsPackages) {
  const clean = specifier.split('?')[0] ?? specifier;

  return APPROVED_STYLESHEET_IMPORT_RE.test(clean) || elementsPackages.some((pkg) => clean === `${pkg}/styles.css`);
}

/**
 * Resolves a path to its canonical real path when it exists on disk, falling back to `resolve(...)`.
 *
 * @param {string} targetPath Path to canonicalize.
 * @returns {string} Canonical absolute path.
 */
function canonicalPath(targetPath) {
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
function isInAuthoringRoot(filePath, authoringRoots) {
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
function uniqueStrings(values) {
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
 * Narrow an unknown value to a plain object record when possible.
 *
 * @param {unknown} value Candidate AST value.
 * @returns {AstNode | null} Object record or null.
 */
function toNode(value) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }

  return Object.fromEntries(Object.entries(value));
}

/**
 * Narrow an unknown value to an array of AST node records.
 *
 * @param {unknown} value Candidate AST child list.
 * @returns {ReadonlyArray<AstNode>} Array of child AST records.
 */
function toNodeArray(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  /** @type {AstNode[]} */
  const results = [];

  for (const element of value) {
    const node = toNode(element);

    if (node !== null) {
      results.push(node);
    }
  }

  return results;
}

/**
 * Extracts a named function node from a `FunctionDeclaration` or function-initialized `VariableDeclarator`.
 *
 * @param {AstNode} record Candidate AST node.
 * @returns {{ readonly name: string; readonly fnNode: AstNode } | null} Extracted name and function node, or null.
 */
function extractNamedFunction(record) {
  if (record.type === 'FunctionDeclaration') {
    const id = toNode(record.id);
    const name = id?.type === 'Identifier' && typeof id.name === 'string' ? id.name : '';

    return { name, fnNode: record };
  }

  if (record.type === 'VariableDeclarator') {
    const id = toNode(record.id);
    const init = toNode(record.init);
    const name = id?.type === 'Identifier' && typeof id.name === 'string' ? id.name : '';

    if (init !== null && FUNCTION_NODE_TYPES.has(String(init.type))) {
      return { name, fnNode: init };
    }
  }

  return null;
}

/**
 * Creates an empty block-counting scope for a component or tab view.
 *
 * @returns {BlockScope} Fresh mutable block scope.
 */
function createBlockScope() {
  return { bodyOffsets: [], returnBranches: [], activeBranch: null };
}

/**
 * Returns true if the path belongs to `@mechane-ai/elements` internal package source.
 *
 * @param {string} filePath Absolute file path.
 * @returns {boolean} Whether the file is internal elements implementation source.
 */
function isInternalElementsPath(filePath) {
  const normalized = filePath.replaceAll('\\', '/');

  return (
    normalized.includes('/packages/browser/elements/packages/') ||
    normalized.includes('/mechane-elements-factory/packages/') ||
    normalized.includes('/node_modules/@mechane-ai/elements/')
  );
}

function isPureElementsStylesheetEntry(source, elementsPackages) {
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

function isApprovedLocalStylesheetImport(filePath, specifier, elementsPackages) {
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

/**
 * Checks a consumer stylesheet file.
 *
 * @param {string} filePath Absolute file path.
 * @param {CheckConfig} config Resolved check configuration.
 * @returns {{ readonly errors: ReadonlyArray<CheckError>; readonly unsafeRefs: ReadonlyArray<UnsafeRef> }} Findings.
 */
function checkStylesheetFile(filePath, config) {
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
function checkHtmlFile(filePath, config) {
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
function collectFiles(targetPath) {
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

/**
 * Computes 1-based line number for a string index.
 *
 * @param {string} source File source text.
 * @param {number} offset Zero-based character offset into source.
 * @returns {number} One-based line number.
 */
function lineOf(source, offset) {
  return source.slice(0, offset).split('\n').length;
}

/**
 * Returns true if the given label string looks like a manual Refresh/Reload/Refetch action.
 *
 * @param {string} label Raw action label text.
 * @returns {boolean} Whether the label is a forbidden manual refresh label.
 */
function isForbiddenRefreshText(label) {
  const normalized = label
    .trim()
    .toLowerCase()
    .replaceAll(/\bre-(fetch|load|fresh)\b/g, 're$1')
    .replaceAll('-', ' ');
  const words = normalized.split(/\s+/).filter((word) => word.length > 0);

  if (words.length === 0 || words.length > REFRESH_WORDS_MAX) {
    return false;
  }

  const first = words[0] ?? '';

  if (FORBIDDEN_REFRESH_WORDS.has(first)) {
    return true;
  }

  const second = words[1] ?? '';

  return (
    words.length >= REFRESH_MODIFIER_WORDS_MIN &&
    REFRESH_MODIFIER_WORDS.has(first) &&
    FORBIDDEN_REFRESH_WORDS.has(second)
  );
}

/**
 * Extracts a JSX element's dotted tag name (e.g. `Button`, `RecordPage.View`).
 *
 * @param {unknown} rawNameNode JSXOpeningElement.name AST node.
 * @returns {string} Dotted JSX tag name or empty string.
 */
function jsxTagName(rawNameNode) {
  const nameNode = toNode(rawNameNode);

  if (nameNode === null) {
    return '';
  }

  if (nameNode.type === 'JSXIdentifier' && typeof nameNode.name === 'string') {
    return nameNode.name;
  }

  if (nameNode.type === 'JSXMemberExpression') {
    const objectName = jsxTagName(nameNode.object);
    const propName = jsxTagName(nameNode.property);

    return objectName.length > 0 && propName.length > 0 ? `${objectName}.${propName}` : '';
  }

  return '';
}

/**
 * Extracts a static string value from a literal, template literal without expressions, or JSXAttribute value.
 *
 * @param {unknown} rawNode Expression or JSXAttribute.value node.
 * @returns {string | null} Resolved static string or null when dynamic.
 */
function staticStringOf(rawNode) {
  const node = toNode(rawNode);

  if (node === null) {
    return null;
  }

  if (node.type === 'Literal' && typeof node.value === 'string') {
    return node.value;
  }

  if (node.type === 'JSXExpressionContainer') {
    return staticStringOf(node.expression);
  }

  if (node.type === 'TemplateLiteral' && toNodeArray(node.expressions).length === 0) {
    const quasis = toNodeArray(node.quasis);
    const first = quasis.at(0);

    if (first === undefined) {
      return null;
    }

    const valueRecord = toNode(first.value);

    if (valueRecord !== null && typeof valueRecord.cooked === 'string') {
      return valueRecord.cooked;
    }
  }

  return null;
}

/**
 * Extracts static string text, or the leading static quasi of a TemplateLiteral with expressions.
 *
 * @param {unknown} rawNode Expression or JSXAttribute.value node.
 * @returns {string | null} Static string or leading template literal chunk, or null.
 */
function leadingStaticTextOf(rawNode) {
  const staticStr = staticStringOf(rawNode);

  if (staticStr !== null) {
    return staticStr;
  }

  const node = toNode(rawNode);

  if (node === null) {
    return null;
  }

  if (node.type === 'JSXExpressionContainer') {
    return leadingStaticTextOf(node.expression);
  }

  if (
    node.type === 'TSAsExpression' ||
    node.type === 'TSSatisfiesExpression' ||
    node.type === 'TSTypeAssertion' ||
    node.type === 'ParenthesizedExpression'
  ) {
    return leadingStaticTextOf(node.expression);
  }

  if (node.type === 'TemplateLiteral') {
    const quasis = toNodeArray(node.quasis);
    const first = quasis.at(0);
    const valueRecord = toNode(first?.value);

    if (valueRecord !== null && typeof valueRecord.cooked === 'string') {
      return valueRecord.cooked;
    }
  }

  return null;
}

/**
 * Extracts all static text chunks from a string literal or TemplateLiteral quasis joined by spaces.
 *
 * @param {unknown} rawNode Expression or JSXAttribute.value node.
 * @returns {string | null} Combined static text or null when not a string/template node.
 */
function staticQuasisTextOf(rawNode) {
  const staticStr = staticStringOf(rawNode);

  if (staticStr !== null) {
    return staticStr;
  }

  const node = toNode(rawNode);

  if (node === null) {
    return null;
  }

  if (node.type === 'JSXExpressionContainer') {
    return staticQuasisTextOf(node.expression);
  }

  if (node.type === 'TemplateLiteral') {
    const chunks = toNodeArray(node.quasis)
      .map((quasi) => {
        const valueRecord = toNode(quasi.value);

        return valueRecord !== null && typeof valueRecord.cooked === 'string' ? valueRecord.cooked : '';
      })
      .filter((chunk) => chunk.length > 0);

    return chunks.length > 0 ? chunks.join(' ') : null;
  }

  return null;
}

/**
 * Checks whether a TemplateLiteral represents a formatted numeric ratio, percentage, confidence interval, or unit metric.
 *
 * @param {AstNode} templateNode TemplateLiteral AST node.
 * @returns {boolean} True when the template literal shape matches a quantitative metric format.
 */
function isMetricTemplateLiteral(templateNode) {
  if (templateNode.type !== 'TemplateLiteral' || toNodeArray(templateNode.expressions).length === 0) {
    return false;
  }

  const quasis = toNodeArray(templateNode.quasis).map((quasi) => {
    const valueRecord = toNode(quasi.value);

    return valueRecord !== null && typeof valueRecord.cooked === 'string' ? valueRecord.cooked : '';
  });
  const skeleton = quasis.join('0').trim();

  return METRIC_TEMPLATE_PATTERNS.some((pattern) => pattern.test(skeleton));
}

/**
 * Inspects a callback expression or function body for a returned metric-shaped TemplateLiteral.
 *
 * @param {unknown} rawNode Callback or expression AST node.
 * @returns {number | null} Character offset of the matching TemplateLiteral, or null.
 */
function findMetricTemplateOffset(rawNode) {
  const node = toNode(rawNode);

  if (node === null) {
    return null;
  }

  if (
    node.type === 'TSAsExpression' ||
    node.type === 'TSSatisfiesExpression' ||
    node.type === 'TSTypeAssertion' ||
    node.type === 'ParenthesizedExpression'
  ) {
    return findMetricTemplateOffset(node.expression);
  }

  if (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression') {
    return findMetricTemplateOffset(node.body);
  }

  if (node.type === 'BlockStatement') {
    for (const stmt of toNodeArray(node.body)) {
      if (stmt.type === 'ReturnStatement') {
        const offset = findMetricTemplateOffset(stmt.argument);

        if (offset !== null) {
          return offset;
        }
      } else if (stmt.type === 'IfStatement') {
        const consequent = findMetricTemplateOffset(stmt.consequent);

        if (consequent !== null) {
          return consequent;
        }

        const alternate = findMetricTemplateOffset(stmt.alternate);

        if (alternate !== null) {
          return alternate;
        }
      }
    }

    return null;
  }

  if (node.type === 'ReturnStatement') {
    return findMetricTemplateOffset(node.argument);
  }

  if (node.type === 'ConditionalExpression') {
    return findMetricTemplateOffset(node.consequent) ?? findMetricTemplateOffset(node.alternate);
  }

  if (node.type === 'LogicalExpression') {
    return findMetricTemplateOffset(node.left) ?? findMetricTemplateOffset(node.right);
  }

  if (node.type === 'TemplateLiteral' && isMetricTemplateLiteral(node)) {
    return typeof node.start === 'number' ? node.start : 0;
  }

  return null;
}

/**
 * Returns true if the AST node is a concrete, non-trivial static string literal suitable for `reason="..."`.
 *
 * @param {unknown} rawNode Expression or JSXAttribute.value node.
 * @returns {boolean} Whether the reason value is a valid static literal.
 */
function isValidStaticReason(rawNode) {
  const value = staticStringOf(rawNode);

  if (value === null) {
    return false;
  }

  const trimmed = value.trim().toLowerCase();

  return trimmed.length >= UNSAFE_REASON_CHARS_MIN && !TRIVIAL_UNSAFE_REASONS.has(trimmed);
}

/**
 * Extracts the static key name of an ObjectExpression `Property` node.
 *
 * @param {AstNode} prop Property AST node.
 * @returns {string} Property name or empty string when computed/dynamic.
 */
function propertyKeyName(prop) {
  if (prop.computed === true) {
    return '';
  }

  const key = toNode(prop.key);

  if (key?.type === 'Identifier' && typeof key.name === 'string') {
    return key.name;
  }

  if (key?.type === 'Literal' && typeof key.value === 'string') {
    return key.value;
  }

  return '';
}

/**
 * Extracts a property key name including computed static string literal keys (e.g. `['data-mechane-page']`).
 *
 * @param {AstNode} prop Property AST node.
 * @returns {string} Static property key name or empty string.
 */
function staticPropertyKeyName(prop) {
  if (prop.computed === true) {
    return staticStringOf(prop.key) ?? '';
  }

  return propertyKeyName(prop);
}

/**
 * Finds a named Property AST node on an ObjectExpression.
 *
 * @param {unknown} rawExpr Expression AST node.
 * @param {string} propName Property name to look up.
 * @returns {AstNode | null} Matching Property AST node or null.
 */
function objectPropertyNode(rawExpr, propName) {
  const expr = toNode(rawExpr);

  if (expr === null || expr.type !== 'ObjectExpression') {
    return null;
  }

  for (const prop of toNodeArray(expr.properties)) {
    if (prop.type === 'Property' && propertyKeyName(prop) === propName) {
      return prop;
    }
  }

  return null;
}

/**
 * Reads the static string value of a named property on an ObjectExpression.
 *
 * @param {unknown} rawExpr Expression AST node.
 * @param {string} propName Property name to inspect.
 * @returns {string | null} Static property string or null.
 */
function objectPropertyString(rawExpr, propName) {
  const prop = objectPropertyNode(rawExpr, propName);

  return prop === null ? null : staticStringOf(prop.value);
}

/**
 * Returns true when an ObjectExpression contains any property whose key is in `keySet`.
 *
 * @param {AstNode} objExpr ObjectExpression AST node.
 * @param {ReadonlySet<string>} keySet Candidate key names.
 * @returns {boolean} True when at least one matching key is present.
 */
function objectHasAnyKey(objExpr, keySet) {
  return toNodeArray(objExpr.properties).some((prop) => prop.type === 'Property' && keySet.has(propertyKeyName(prop)));
}

/**
 * Collects plain static text inside a JSXElement's children.
 *
 * @param {ReadonlyArray<AstNode>} children JSXElement.children array.
 * @returns {string} Concatenated static text.
 */
function jsxStaticText(children) {
  return children
    .map((child) => {
      if (child.type === 'JSXText' && typeof child.value === 'string') {
        return child.value;
      }

      if (child.type === 'JSXExpressionContainer') {
        return staticStringOf(child.expression) ?? '';
      }

      if (child.type === 'JSXElement') {
        return jsxStaticText(toNodeArray(child.children));
      }

      return '';
    })
    .join(' ')
    .trim();
}

/**
 * Extracts a named JSXAttribute from a JSXOpeningElement.
 *
 * @param {AstNode} opening JSXOpeningElement node.
 * @param {string} attrName Attribute name to look up.
 * @returns {AstNode | undefined} Matching JSXAttribute node if present.
 */
function getJsxAttr(opening, attrName) {
  return toNodeArray(opening.attributes).find((attr) => {
    if (attr.type !== 'JSXAttribute') {
      return false;
    }

    const nameRecord = toNode(attr.name);

    return nameRecord !== null && nameRecord.name === attrName;
  });
}

/**
 * Checks whether an AST subtree contains a `.map(...)` call expression.
 *
 * @param {unknown} value AST node to search.
 * @returns {boolean} True if any `.map(...)` CallExpression exists within value.
 */
function containsMapCall(value) {
  if (Array.isArray(value)) {
    return value.some((entry) => containsMapCall(entry));
  }

  const record = toNode(value);

  if (record === null) {
    return false;
  }

  if (record.type === 'CallExpression') {
    const callee = toNode(record.callee);
    const prop = toNode(callee?.property);

    if (callee?.type === 'MemberExpression' && prop?.name === 'map') {
      return true;
    }
  }

  return Object.entries(record).some(([key, child]) => !SKIPPED_AST_KEYS.has(key) && containsMapCall(child));
}

/**
 * Counts direct or nested JSXElement nodes matching a tag predicate within a JSX subtree.
 *
 * @param {unknown} value AST node to scan.
 * @param {(tag: string) => boolean} matches Tag predicate.
 * @returns {number} Count of matching JSX elements.
 */
function countMatchingJsx(value, matches) {
  if (Array.isArray(value)) {
    let total = 0;

    for (const entry of value) {
      total += countMatchingJsx(entry, matches);
    }

    return total;
  }

  const record = toNode(value);

  if (record === null) {
    return 0;
  }

  const opening = toNode(record.openingElement);
  let total = record.type === 'JSXElement' && matches(jsxTagName(opening?.name)) ? 1 : 0;

  for (const [key, child] of Object.entries(record)) {
    if (!SKIPPED_AST_KEYS.has(key)) {
      total += countMatchingJsx(child, matches);
    }
  }

  return total;
}

/**
 * Searches an expression or callback AST subtree for direct property access to prose fields (`.notes`, `.description`,
 * `.summary`, `.message`, `.details`, `.reason`, `.error`).
 *
 * @param {unknown} value Expression or function AST node.
 * @returns {string | null} First matched prose field name or null.
 */
function findProseMemberAccess(value) {
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = findProseMemberAccess(entry);

      if (found !== null) {
        return found;
      }
    }

    return null;
  }

  const record = toNode(value);

  if (record === null) {
    return null;
  }

  if (record.type === 'MemberExpression') {
    if (record.computed === true) {
      const propName = staticStringOf(record.property);

      if (propName !== null && PROSE_FIELD_NAMES.has(propName)) {
        return propName;
      }
    } else {
      const prop = toNode(record.property);

      if (prop?.type === 'Identifier' && typeof prop.name === 'string' && PROSE_FIELD_NAMES.has(prop.name)) {
        return prop.name;
      }
    }
  }

  for (const [key, child] of Object.entries(record)) {
    if (!SKIPPED_AST_KEYS.has(key)) {
      const found = findProseMemberAccess(child);

      if (found !== null) {
        return found;
      }
    }
  }

  return null;
}

/**
 * Returns true when an AST subtree contains a JSXElement or JSXFragment.
 *
 * @param {unknown} value AST node to inspect.
 * @returns {boolean} True when JSX exists in the subtree.
 */
function containsJsx(value) {
  if (Array.isArray(value)) {
    return value.some((entry) => containsJsx(entry));
  }

  const record = toNode(value);

  if (record === null) {
    return false;
  }

  if (record.type === 'JSXElement' || record.type === 'JSXFragment') {
    return true;
  }

  return Object.entries(record).some(([key, child]) => !SKIPPED_AST_KEYS.has(key) && containsJsx(child));
}

/**
 * Collects bound identifier names from a binding pattern (`Identifier`, `ObjectPattern`, `ArrayPattern`, etc.).
 *
 * @param {unknown} rawPattern Binding pattern AST node.
 * @param {Set<string>} out Destination set of identifier names.
 */
function collectPatternIdentifiers(rawPattern, out) {
  const node = toNode(rawPattern);

  if (node === null) {
    return;
  }

  if (node.type === 'Identifier' && typeof node.name === 'string') {
    out.add(node.name);
    return;
  }

  if (node.type === 'AssignmentPattern') {
    collectPatternIdentifiers(node.left, out);
    return;
  }

  if (node.type === 'RestElement') {
    collectPatternIdentifiers(node.argument, out);
    return;
  }

  if (node.type === 'ArrayPattern') {
    for (const element of toNodeArray(node.elements)) {
      collectPatternIdentifiers(element, out);
    }

    return;
  }

  if (node.type === 'ObjectPattern') {
    for (const prop of toNodeArray(node.properties)) {
      if (prop.type === 'RestElement') {
        collectPatternIdentifiers(prop.argument, out);
      } else {
        collectPatternIdentifiers(prop.value, out);
      }
    }
  }
}

/**
 * Returns true if the expression (unwrapped through JSX containers and TS assertions) is an inline `async` function.
 *
 * @param {unknown} rawNode Expression or JSXAttribute.value AST node.
 * @returns {boolean} True when the value is an inline async arrow or function expression.
 */
function isAsyncFunctionNode(rawNode) {
  let current = toNode(rawNode);

  if (current?.type === 'JSXExpressionContainer') {
    current = toNode(current.expression);
  }

  while (
    current !== null &&
    (current.type === 'TSAsExpression' ||
      current.type === 'TSSatisfiesExpression' ||
      current.type === 'TSTypeAssertion' ||
      current.type === 'ParenthesizedExpression')
  ) {
    current = toNode(current.expression);
  }

  return (
    current !== null &&
    (current.type === 'ArrowFunctionExpression' || current.type === 'FunctionExpression') &&
    current.async === true
  );
}

/**
 * Extracts a simple callee name for direct calls (`foo(...)`) or member calls (`obj.foo(...)`).
 *
 * @param {unknown} rawCallee CallExpression.callee AST node.
 * @returns {{ readonly name: string; readonly objectName: string }} Callee property/identifier name and optional object
 *   name.
 */
function readCalleeName(rawCallee) {
  const callee = toNode(rawCallee);

  if (callee === null) {
    return { name: '', objectName: '' };
  }

  if (callee.type === 'Identifier' && typeof callee.name === 'string') {
    return { name: callee.name, objectName: '' };
  }

  if (callee.type === 'MemberExpression' && callee.computed !== true) {
    const prop = toNode(callee.property);
    const obj = toNode(callee.object);
    const name = prop?.type === 'Identifier' && typeof prop.name === 'string' ? prop.name : '';
    const objectName = obj?.type === 'Identifier' && typeof obj.name === 'string' ? obj.name : '';

    return { name, objectName };
  }

  return { name: '', objectName: '' };
}

/**
 * Checks whether an AST subtree invokes `fetch`, `authFetch`, or any local fetch helper function.
 *
 * @param {unknown} value AST subtree to inspect.
 * @param {ReadonlySet<string>} localHelpers Names of local helper functions that invoke fetch.
 * @returns {boolean} True when a fetch call is found.
 */
function containsFetchCall(value, localHelpers) {
  if (Array.isArray(value)) {
    return value.some((entry) => containsFetchCall(entry, localHelpers));
  }

  const record = toNode(value);

  if (record === null) {
    return false;
  }

  if (record.type === 'CallExpression') {
    const { name } = readCalleeName(record.callee);

    if (FETCH_CALLEE_NAMES.has(name) || localHelpers.has(name)) {
      return true;
    }
  }

  return Object.entries(record).some(
    ([key, child]) => !SKIPPED_AST_KEYS.has(key) && containsFetchCall(child, localHelpers),
  );
}

/**
 * Returns true if an `Unsafe*` tag name requires a concrete `reason="..."` prop (standalone or compound root part).
 *
 * @param {string} canonical Resolved canonical JSX tag name.
 * @param {boolean} fromUnsafe Whether the symbol was imported from `@mechane-ai/elements/unsafe`.
 * @returns {boolean} True when `reason` is mandatory.
 */
function requiresUnsafeReasonTag(canonical, fromUnsafe) {
  if (!fromUnsafe && !/^Unsafe[A-Z]/.test(canonical)) {
    return false;
  }

  if (!canonical.includes('.')) {
    return true;
  }

  const lastPart = canonical.split('.').at(-1) ?? '';

  return UNSAFE_COMPOUND_ROOT_PARTS.has(lastPart);
}

/**
 * Checks whether a single React component or hook function combines `useState` with a `useEffect` fetch call.
 *
 * @param {AstNode} fnNode Function AST node.
 * @param {string} fnName Declared function/variable name (empty if anonymous).
 * @returns {number | null} Offset of the offending `useEffect` call, or null when clean.
 */
function findEphemeralEffectFetch(fnNode, fnName) {
  const isReactComponentOrHook = /^(?:[A-Z]|use[A-Z])/.test(fnName) || containsJsx(fnNode.body);

  if (!isReactComponentOrHook) {
    return null;
  }

  /** @type {Set<string>} */
  const localFetchHelpers = new Set();
  /** @type {{ readonly offset: number; readonly callback: AstNode | undefined }[]} */
  const effectCalls = [];
  const state = { hasUseState: false };

  /**
   * Scans the function body while skipping nested named component/hook functions.
   *
   * @param {unknown} rawNode Current AST node.
   */
  function scan(rawNode) {
    if (Array.isArray(rawNode)) {
      for (const entry of rawNode) {
        scan(entry);
      }

      return;
    }

    const record = toNode(rawNode);

    if (record === null) {
      return;
    }

    const namedFn = extractNamedFunction(record);

    if (namedFn !== null) {
      if (/^(?:[A-Z]|use[A-Z])/.test(namedFn.name)) {
        return;
      }

      if (namedFn.name.length > 0 && containsFetchCall(namedFn.fnNode.body, localFetchHelpers)) {
        localFetchHelpers.add(namedFn.name);
      }
    }

    if (record.type === 'CallExpression') {
      const { name } = readCalleeName(record.callee);

      if (name === 'useState') {
        state.hasUseState = true;
      }

      if (name === 'useEffect') {
        const args = toNodeArray(record.arguments);
        const startOffset = typeof record.start === 'number' ? record.start : 0;

        effectCalls.push({ offset: startOffset, callback: args.at(0) });
      }
    }

    for (const [key, child] of Object.entries(record)) {
      if (!SKIPPED_AST_KEYS.has(key)) {
        scan(child);
      }
    }
  }

  scan(fnNode.body);

  if (!state.hasUseState) {
    return null;
  }

  for (const effectCall of effectCalls) {
    if (containsFetchCall(effectCall.callback, localFetchHelpers)) {
      return effectCall.offset;
    }
  }

  return null;
}

/**
 * Scans one TypeScript/JSX file using `oxc-parser` AST traversal for mechane elements anti-patterns.
 *
 * @param {string} filePath Absolute path to the file to scan.
 * @param {CheckConfig} config Resolved check configuration.
 * @returns {{ readonly errors: ReadonlyArray<CheckError>; readonly unsafeRefs: ReadonlyArray<UnsafeRef> }} Errors and
 *   unsafe imports found in the file.
 */
function checkFile(filePath, config) {
  const ext = extname(filePath).toLowerCase();

  if (STYLESHEET_EXTENSIONS.has(ext)) {
    return checkStylesheetFile(filePath, config);
  }

  if (HTML_EXTENSIONS.has(ext)) {
    return checkHtmlFile(filePath, config);
  }

  const source = readFileSync(filePath, 'utf8');
  const rel = relative(config.cwd, filePath);
  const displayPackage = config.displayPackage;
  const parsed = parseSync(filePath, source);
  const normalizedPath = filePath.replaceAll('\\', '/');
  const isInternalFile = isInternalElementsPath(filePath);
  const isAuthoringFile = !isInternalFile && isInAuthoringRoot(filePath, config.authoringRoots);
  const isJsxFile = JSX_EXTENSIONS.has(extname(filePath));
  const isUiFetchRestrictedPath =
    !isInternalFile &&
    !TEST_OR_STORY_RE.test(normalizedPath) &&
    UI_PAGE_OR_COMPONENT_DIR_RE.test(normalizedPath) &&
    !DATA_LAYER_DIR_RE.test(normalizedPath);

  /** @type {CheckError[]} */
  const errors = [];
  /** @type {UnsafeRef[]} */
  const unsafeRefs = [];
  /**
   * @type {Map<
   *   string,
   *   {
   *     readonly kind: 'named' | 'namespace' | 'default';
   *     readonly source: string;
   *     readonly imported: string;
   *     readonly fromElements: boolean;
   *     readonly fromUnsafe: boolean;
   *   }
   * >}
   */
  const importsByLocal = new Map();
  /** @type {Map<string, { readonly kind: 'namespace' | 'named'; readonly imported: string }>} */
  const stylexImportsByLocal = new Map();
  /** @type {Set<string>} */
  const reportedSpecifiers = new Set();
  /** @type {Set<number>} */
  const checkedSecondaryOffsets = new Set();
  /** @type {Set<number>} */
  const checkedColumnArrayOffsets = new Set();
  /** @type {Set<number>} */
  const checkedRawColumnCellOffsets = new Set();
  /** @type {Set<number>} */
  const checkedColumnLabelOffsets = new Set();
  /** @type {Set<number>} */
  const checkedDuplicateIdOffsets = new Set();
  /** @type {Set<number>} */
  const checkedAsyncActionOffsets = new Set();
  /** @type {Set<number>} */
  const reportedBlockLines = new Set();
  /** @type {Set<number>} */
  const reportedFetchLines = new Set();
  /** @type {Set<number>} */
  const reportedHexOffsets = new Set();

  /**
   * Validates any static, re-exported, dynamic `import(...)`, `require(...)`, or TS import-type module specifier.
   *
   * @param {string} specifier Module specifier string.
   * @param {number} offset Source character offset for diagnostics.
   * @param {'import' | 're-export' | 'dynamic' | 'require' | 'type'} accessKind How the specifier was referenced.
   */
  function checkModuleSpecifier(specifier, offset, accessKind) {
    const line = lineOf(source, offset);
    const dedupe = (rule) => {
      const key = `${offset}:${rule}:${specifier}`;

      if (reportedSpecifiers.has(key)) {
        return false;
      }

      reportedSpecifiers.add(key);

      return true;
    };

    if (isUnsafeSpecifier(specifier, config.elementsPackages) && dedupe('__unsafeRef')) {
      unsafeRefs.push({ file: rel, line });
    }

    if (isInternalFile) {
      return;
    }

    const forbiddenPkg = matchedForbiddenPackage(specifier, config.forbiddenPackages);

    if (forbiddenPkg !== null && dedupe('mechane/forbidden-package')) {
      const fixText =
        displayPackage !== forbiddenPkg
          ? `Import from "${displayPackage}" instead of "${forbiddenPkg}".`
          : `Remove references to forbidden package "${forbiddenPkg}".`;

      errors.push({
        file: rel,
        line,
        rule: 'mechane/forbidden-package',
        message: `Forbidden package ${accessKind} "${specifier}" matches forbidden package "${forbiddenPkg}". Fix: ${fixText}`,
      });
    }

    const isAuthoringSpec = isAuthoringOnlySpecifier(specifier, config.elementsPackages);

    if (isAuthoringSpec && !isAuthoringFile && dedupe('mechane/no-authoring-import-in-app')) {
      errors.push({
        file: rel,
        line,
        rule: 'mechane/no-authoring-import-in-app',
        message: `Authoring-only ${accessKind} "${specifier}" is forbidden in application code (cannot be waived with --allow-unsafe). Fix: Compose public components from "${displayPackage}" instead, or place custom StyleX authoring modules inside an explicit authoring root.`,
      });
    }

    if (!isAuthoringFile && specifier.startsWith('@ui-sdk/') && dedupe('mechane/no-ui-sdk-alongside-elements')) {
      const verb =
        accessKind === 're-export'
          ? 're-export'
          : accessKind === 'dynamic'
            ? 'dynamically import'
            : accessKind === 'require'
              ? 'require'
              : 'import';

      errors.push({
        file: rel,
        line,
        rule: 'mechane/no-ui-sdk-alongside-elements',
        message: `Do not ${verb} "${specifier}" primitives in consumer code. Fix: Replace "${specifier}" with the matching ${displayPackage} component (e.g. Button, Dialog, Menu, Input).`,
      });
    }

    if (
      !isAuthoringSpec &&
      STYLESHEET_SPECIFIER_RE.test(specifier) &&
      !isApprovedStylesheetSpecifier(specifier, config.elementsPackages) &&
      !isApprovedLocalStylesheetImport(filePath, specifier, config.elementsPackages) &&
      dedupe('mechane/no-consumer-stylesheet')
    ) {
      errors.push({
        file: rel,
        line,
        rule: 'mechane/no-consumer-stylesheet',
        message: `Do not import consumer stylesheet "${specifier}". Fix: Remove local CSS/CSS-Module imports and import "${displayPackage}/styles.css" once in your entrypoint.`,
      });
    }

    if (
      CONSUMER_STYLE_AUTHORING_PACKAGES.has(specifier) &&
      !(isAuthoringFile && specifier === STYLEX_PACKAGE) &&
      dedupe('mechane/no-consumer-style-authoring')
    ) {
      errors.push({
        file: rel,
        line,
        rule: 'mechane/no-consumer-style-authoring',
        message: `Do not author application styles with "${specifier}". Fix: Compose ${displayPackage} surfaces and primitives without custom styling libraries.`,
      });
    }
  }

  /**
   * Checks a StyleX call expression (`stylex.create`, `stylex.createTheme`, `stylex.defineVars`) for raw hex color
   * literals, resolving local `const` references inside the file.
   *
   * @param {unknown} rawNode Expression AST node to inspect.
   * @param {number} fallbackOffset Source offset fallback.
   * @param {ReadonlyMap<string, AstNode>} [varInits] In-scope variable initializers.
   * @param {Set<string>} [seenVars] Cycle guard for variable lookups.
   */
  function checkRawHexColorNode(rawNode, fallbackOffset, varInits, seenVars) {
    if (Array.isArray(rawNode)) {
      for (const entry of rawNode) {
        checkRawHexColorNode(entry, fallbackOffset, varInits, seenVars);
      }

      return;
    }

    const node = unwrapExpression(rawNode);

    if (node === null) {
      return;
    }

    const nodeOffset = typeof node.start === 'number' ? node.start : fallbackOffset;

    if (node.type === 'Literal' && typeof node.value === 'string') {
      const match = HEX_COLOR_RE.exec(node.value);

      if (match !== null && !reportedHexOffsets.has(nodeOffset)) {
        reportedHexOffsets.add(nodeOffset);
        errors.push({
          file: rel,
          line: lineOf(source, nodeOffset),
          rule: 'mechane/no-raw-hex-color',
          message: `Avoid raw hex color "${match[0].trim()}" in style definitions. Fix: Use semantic color tokens from ${displayPackage}/tokens.stylex instead.`,
        });
      }

      return;
    }

    if (node.type === 'TemplateLiteral') {
      const text = staticQuasisTextOf(node);
      const match = text === null ? null : HEX_COLOR_RE.exec(text);

      if (match !== null && !reportedHexOffsets.has(nodeOffset)) {
        reportedHexOffsets.add(nodeOffset);
        errors.push({
          file: rel,
          line: lineOf(source, nodeOffset),
          rule: 'mechane/no-raw-hex-color',
          message: `Avoid raw hex color "${match[0].trim()}" in style definitions. Fix: Use semantic color tokens from ${displayPackage}/tokens.stylex instead.`,
        });
      }

      for (const expr of toNodeArray(node.expressions)) {
        checkRawHexColorNode(expr, nodeOffset, varInits, seenVars);
      }

      return;
    }

    if (node.type === 'Identifier' && typeof node.name === 'string' && varInits !== undefined) {
      const visited = seenVars ?? new Set();

      if (visited.has(node.name)) {
        return;
      }

      visited.add(node.name);
      const target = varInits.get(node.name);

      if (target !== undefined) {
        checkRawHexColorNode(target, fallbackOffset, varInits, visited);
      }

      return;
    }

    if (node.type === 'ObjectExpression') {
      for (const prop of toNodeArray(node.properties)) {
        if (prop.type === 'Property') {
          const propOffset = typeof prop.start === 'number' ? prop.start : nodeOffset;

          checkRawHexColorNode(prop.value, propOffset, varInits, seenVars);
        } else if (prop.type === 'SpreadElement') {
          checkRawHexColorNode(prop.argument, nodeOffset, varInits, seenVars);
        }
      }

      return;
    }

    if (node.type === 'ArrayExpression') {
      for (const el of toNodeArray(node.elements)) {
        checkRawHexColorNode(el, nodeOffset, varInits, seenVars);
      }

      return;
    }

    if (node.type === 'ConditionalExpression') {
      checkRawHexColorNode(node.consequent, nodeOffset, varInits, seenVars);
      checkRawHexColorNode(node.alternate, nodeOffset, varInits, seenVars);
      return;
    }

    if (node.type === 'LogicalExpression') {
      checkRawHexColorNode(node.left, nodeOffset, varInits, seenVars);
      checkRawHexColorNode(node.right, nodeOffset, varInits, seenVars);
    }
  }

  /**
   * Returns true if `callee` invokes a StyleX authoring factory (`stylex.create`, `createTheme`, `defineVars`).
   *
   * @param {unknown} rawCallee CallExpression.callee AST node.
   * @param {ReadonlySet<string>} [shadowedLocals] Locally shadowed identifiers.
   * @returns {boolean} True when callee is a StyleX style/theme/var factory call.
   */
  function isStylexColorFactoryCall(rawCallee, shadowedLocals) {
    const callee = unwrapExpression(rawCallee);

    if (callee === null) {
      return false;
    }

    if (callee.type === 'Identifier' && typeof callee.name === 'string') {
      if (shadowedLocals?.has(callee.name) === true) {
        return false;
      }

      const binding = stylexImportsByLocal.get(callee.name);

      return binding !== undefined && binding.kind === 'named' && STYLEX_COLOR_CALL_NAMES.has(binding.imported);
    }

    if (callee.type === 'MemberExpression' && callee.computed !== true) {
      const obj = unwrapExpression(callee.object);
      const prop = toNode(callee.property);

      if (
        obj?.type === 'Identifier' &&
        typeof obj.name === 'string' &&
        shadowedLocals?.has(obj.name) !== true &&
        prop?.type === 'Identifier' &&
        typeof prop.name === 'string'
      ) {
        const binding = stylexImportsByLocal.get(obj.name);

        return binding !== undefined && binding.kind === 'namespace' && STYLEX_COLOR_CALL_NAMES.has(prop.name);
      }
    }

    return false;
  }

  for (const parseError of parsed.errors) {
    const firstLabel = parseError.labels.at(0);
    const offset = firstLabel === undefined ? 0 : firstLabel.start;

    errors.push({
      file: rel,
      line: lineOf(source, offset),
      rule: 'mechane/parse-error',
      message: `${parseError.message} Fix: Resolve the TypeScript/JSX syntax error before re-running mechane-elements-check.`,
    });
  }

  let hasElementsImport = false;
  let hasTanstackCacheImport = false;

  for (const stmt of parsed.module.staticImports) {
    const specifier = stmt.moduleRequest.value;
    const fromElements = isElementsSpecifier(specifier, config.elementsPackages);
    const fromUnsafe = isUnsafeSpecifier(specifier, config.elementsPackages);

    if (fromElements && !isAuthoringOnlySpecifier(specifier, config.elementsPackages)) {
      hasElementsImport = true;
    }

    if (TANSTACK_CACHE_PACKAGES.some((pkg) => specifier === pkg || specifier.startsWith(`${pkg}/`))) {
      hasTanstackCacheImport = true;
    }

    checkModuleSpecifier(specifier, stmt.start, 'import');

    for (const entry of stmt.entries) {
      const localName = entry.localName.value;

      if (localName.length === 0) {
        continue;
      }

      if (specifier === STYLEX_PACKAGE) {
        if (entry.importName.kind === 'NamespaceObject' || entry.importName.kind === 'Default') {
          stylexImportsByLocal.set(localName, { kind: 'namespace', imported: '*' });
        } else if (entry.importName.name !== null) {
          stylexImportsByLocal.set(localName, { kind: 'named', imported: entry.importName.name });
        }
      }

      if (entry.importName.kind === 'NamespaceObject') {
        importsByLocal.set(localName, {
          kind: 'namespace',
          source: specifier,
          imported: '*',
          fromElements,
          fromUnsafe,
        });
      } else if (entry.importName.kind === 'Default') {
        importsByLocal.set(localName, {
          kind: 'default',
          source: specifier,
          imported: 'default',
          fromElements,
          fromUnsafe,
        });
      } else if (entry.importName.name !== null) {
        importsByLocal.set(localName, {
          kind: 'named',
          source: specifier,
          imported: entry.importName.name,
          fromElements,
          fromUnsafe,
        });
      }
    }
  }

  for (const stmt of parsed.module.staticExports) {
    /** @type {Set<string>} */
    const seenModules = new Set();

    for (const entry of stmt.entries) {
      const mod = entry.moduleRequest?.value;

      if (mod !== undefined && !seenModules.has(mod)) {
        seenModules.add(mod);
        checkModuleSpecifier(mod, stmt.start, 're-export');
      }
    }
  }

  /**
   * Resolves a JSX tag name or dotted identifier back to its canonical imported symbol name with source provenance.
   *
   * @param {string} rawTag JSX tag name or dotted identifier as written.
   * @param {ReadonlySet<string>} [shadowedLocals] Locally declared identifiers shadowing module imports.
   * @param {ReadonlyMap<string, ResolvedSymbol>} [symbolAliases] Locally destructured/aliased elements symbols.
   * @returns {ResolvedSymbol} Canonical name and `@mechane-ai/elements` provenance flags.
   */
  function resolveTag(rawTag, shadowedLocals, symbolAliases) {
    if (rawTag.length === 0) {
      return { canonical: '', fromElements: false, fromUnsafe: false };
    }

    const parts = rawTag.split('.');
    const rootIdent = parts[0] ?? rawTag;
    const alias = symbolAliases?.get(rootIdent);

    if (alias !== undefined) {
      if (alias.canonical === '*') {
        const memberPath = parts.slice(1).join('.');

        return {
          canonical: memberPath.length > 0 ? memberPath : rawTag,
          fromElements: alias.fromElements && memberPath.length > 0,
          fromUnsafe: alias.fromUnsafe && memberPath.length > 0,
        };
      }

      const suffix = parts.length > 1 ? `.${parts.slice(1).join('.')}` : '';

      return {
        canonical: `${alias.canonical}${suffix}`,
        fromElements: alias.fromElements,
        fromUnsafe: alias.fromUnsafe,
      };
    }

    if (shadowedLocals?.has(rootIdent) === true) {
      return { canonical: rawTag, fromElements: false, fromUnsafe: false };
    }

    const binding = importsByLocal.get(rootIdent);

    if (binding === undefined) {
      return { canonical: rawTag, fromElements: false, fromUnsafe: false };
    }

    if (binding.kind === 'namespace') {
      const memberPath = parts.slice(1).join('.');

      return {
        canonical: memberPath.length > 0 ? memberPath : rawTag,
        fromElements: binding.fromElements && memberPath.length > 0,
        fromUnsafe: binding.fromUnsafe && memberPath.length > 0,
      };
    }

    if (binding.kind === 'default') {
      return { canonical: rawTag, fromElements: binding.fromElements, fromUnsafe: binding.fromUnsafe };
    }

    const suffix = parts.length > 1 ? `.${parts.slice(1).join('.')}` : '';

    return {
      canonical: `${binding.imported}${suffix}`,
      fromElements: binding.fromElements,
      fromUnsafe: binding.fromUnsafe,
    };
  }

  /**
   * Resolves an arbitrary Identifier or MemberExpression (including computed string keys) back to its elements symbol
   * provenance, accounting for destructured and aliased local bindings.
   *
   * @param {unknown} rawExpr Candidate AST expression.
   * @param {ReadonlySet<string>} [shadowedLocals] Shadowed local identifiers.
   * @param {ReadonlyMap<string, ResolvedSymbol>} [symbolAliases] Locally aliased elements symbols.
   * @returns {ResolvedSymbol} Resolved canonical symbol path and provenance flags.
   */
  function resolveExprSymbol(rawExpr, shadowedLocals, symbolAliases) {
    const node = unwrapExpression(rawExpr);

    if (node === null) {
      return { canonical: '', fromElements: false, fromUnsafe: false };
    }

    if (node.type === 'Identifier' && typeof node.name === 'string') {
      const alias = symbolAliases?.get(node.name);

      if (alias !== undefined) {
        return alias;
      }

      if (shadowedLocals?.has(node.name) === true) {
        return { canonical: node.name, fromElements: false, fromUnsafe: false };
      }

      const binding = importsByLocal.get(node.name);

      if (binding === undefined) {
        return { canonical: node.name, fromElements: false, fromUnsafe: false };
      }

      if (binding.kind === 'namespace') {
        return { canonical: '*', fromElements: binding.fromElements, fromUnsafe: binding.fromUnsafe };
      }

      if (binding.kind === 'default') {
        return { canonical: node.name, fromElements: binding.fromElements, fromUnsafe: binding.fromUnsafe };
      }

      return { canonical: binding.imported, fromElements: binding.fromElements, fromUnsafe: binding.fromUnsafe };
    }

    if (node.type === 'MemberExpression') {
      let propName = '';

      if (node.computed === true) {
        propName = staticStringOf(node.property) ?? '';
      } else {
        const prop = toNode(node.property);

        propName = prop?.type === 'Identifier' && typeof prop.name === 'string' ? prop.name : '';
      }

      if (propName.length === 0) {
        return { canonical: '', fromElements: false, fromUnsafe: false };
      }

      const base = resolveExprSymbol(node.object, shadowedLocals, symbolAliases);

      if (!base.fromElements && !base.fromUnsafe) {
        return { canonical: '', fromElements: false, fromUnsafe: false };
      }

      const canonical = base.canonical === '*' ? propName : `${base.canonical}.${propName}`;

      return { canonical, fromElements: base.fromElements, fromUnsafe: base.fromUnsafe };
    }

    return { canonical: '', fromElements: false, fromUnsafe: false };
  }

  /**
   * Binds local identifiers declared via destructuring or assignment from an elements symbol into `outAliases`.
   *
   * @param {unknown} rawPattern Binding pattern AST node (`Identifier`, `ObjectPattern`, `AssignmentPattern`).
   * @param {ResolvedSymbol} resolvedInit Provenance of the initializer expression.
   * @param {Map<string, ResolvedSymbol>} outAliases Destination alias map.
   */
  function collectPatternAliases(rawPattern, resolvedInit, outAliases) {
    if (!resolvedInit.fromElements && !resolvedInit.fromUnsafe) {
      return;
    }

    const pattern = toNode(rawPattern);

    if (pattern === null) {
      return;
    }

    if (pattern.type === 'Identifier' && typeof pattern.name === 'string') {
      outAliases.set(pattern.name, resolvedInit);
      return;
    }

    if (pattern.type === 'AssignmentPattern') {
      collectPatternAliases(pattern.left, resolvedInit, outAliases);
      return;
    }

    if (pattern.type === 'ObjectPattern') {
      for (const prop of toNodeArray(pattern.properties)) {
        if (prop.type !== 'Property') {
          continue;
        }

        const keyName = propertyKeyName(prop);

        if (keyName.length === 0) {
          continue;
        }

        const childCanonical = resolvedInit.canonical === '*' ? keyName : `${resolvedInit.canonical}.${keyName}`;

        collectPatternAliases(
          prop.value,
          { canonical: childCanonical, fromElements: resolvedInit.fromElements, fromUnsafe: resolvedInit.fromUnsafe },
          outAliases,
        );
      }
    }
  }

  /**
   * Collects shadowed locals, destructured/aliased elements symbols, and local variable initializers for a statement
   * list (module top-level or block body).
   *
   * @param {ReadonlyArray<AstNode>} statements Statement AST nodes.
   * @param {ReadonlySet<string>} baseShadowed Outer shadowed locals.
   * @param {ReadonlyMap<string, ResolvedSymbol>} baseAliases Outer elements symbol aliases.
   * @param {ReadonlyMap<string, AstNode>} baseVarInits Outer variable initializers.
   * @returns {{
   *   readonly shadowedLocals: Set<string>;
   *   readonly symbolAliases: Map<string, ResolvedSymbol>;
   *   readonly varInits: Map<string, AstNode>;
   * }} Next scope binding maps.
   */
  function collectScopeBindings(statements, baseShadowed, baseAliases, baseVarInits) {
    /** @type {Set<string>} */
    const nextShadowed = new Set(baseShadowed);
    /** @type {Map<string, ResolvedSymbol>} */
    const nextAliases = new Map(baseAliases);
    /** @type {Map<string, AstNode>} */
    const nextVarInits = new Map(baseVarInits);

    for (const stmt of statements) {
      const decl =
        stmt.type === 'ExportNamedDeclaration' || stmt.type === 'ExportDefaultDeclaration'
          ? toNode(stmt.declaration)
          : stmt;

      if (decl === null) {
        continue;
      }

      if (decl.type === 'FunctionDeclaration' || decl.type === 'ClassDeclaration') {
        const id = toNode(decl.id);

        if (id?.type === 'Identifier' && typeof id.name === 'string') {
          nextShadowed.add(id.name);
          nextAliases.delete(id.name);
          nextVarInits.delete(id.name);
        }
      }
    }

    for (const stmt of statements) {
      const decl =
        stmt.type === 'ExportNamedDeclaration' || stmt.type === 'ExportDefaultDeclaration'
          ? toNode(stmt.declaration)
          : stmt;

      if (decl === null || decl.type !== 'VariableDeclaration') {
        continue;
      }

      for (const declarator of toNodeArray(decl.declarations)) {
        /** @type {Set<string>} */
        const boundIds = new Set();

        collectPatternIdentifiers(declarator.id, boundIds);
        const resolvedInit = resolveExprSymbol(declarator.init, nextShadowed, nextAliases);

        for (const name of boundIds) {
          nextShadowed.add(name);
          nextAliases.delete(name);
          nextVarInits.delete(name);
        }

        if (resolvedInit.fromElements || resolvedInit.fromUnsafe) {
          /** @type {Map<string, ResolvedSymbol>} */
          const freshAliases = new Map();

          collectPatternAliases(declarator.id, resolvedInit, freshAliases);

          for (const [aliasName, aliasTarget] of freshAliases) {
            nextAliases.set(aliasName, aliasTarget);
            nextShadowed.delete(aliasName);
          }
        } else {
          const idNode = toNode(declarator.id);
          const initNode = toNode(declarator.init);

          if (idNode?.type === 'Identifier' && typeof idNode.name === 'string' && initNode !== null) {
            nextVarInits.set(idNode.name, initNode);
          }
        }
      }
    }

    return { shadowedLocals: nextShadowed, symbolAliases: nextAliases, varInits: nextVarInits };
  }

  /**
   * Checks whether a JSXElement subtree contains an icon matching one of the forbidden refresh icon names.
   *
   * @param {ReadonlyArray<AstNode>} children JSXElement.children array.
   * @returns {string | null} First matched icon tag name or null.
   */
  function findRefreshIconInChildren(children) {
    for (const child of children) {
      if (child.type === 'JSXElement') {
        const opening = toNode(child.openingElement);
        const canonical = resolveTag(jsxTagName(opening?.name)).canonical;

        if (REFRESH_ICON_NAMES.has(canonical)) {
          return canonical;
        }

        const nested = findRefreshIconInChildren(toNodeArray(child.children));

        if (nested !== null) {
          return nested;
        }
      }
    }

    return null;
  }

  /**
   * Checks whether an expression (JSX element, identifier, or static string) references a forbidden refresh icon.
   *
   * @param {unknown} rawNode Expression or JSXAttribute.value node.
   * @returns {string | null} First matched refresh icon name or null.
   */
  function findRefreshIconInExpr(rawNode) {
    const node = toNode(rawNode);

    if (node === null) {
      return null;
    }

    if (node.type === 'JSXExpressionContainer') {
      return findRefreshIconInExpr(node.expression);
    }

    if (node.type === 'JSXElement') {
      const opening = toNode(node.openingElement);
      const canonical = resolveTag(jsxTagName(opening?.name)).canonical;

      if (REFRESH_ICON_NAMES.has(canonical)) {
        return canonical;
      }

      return findRefreshIconInChildren(toNodeArray(node.children));
    }

    if (node.type === 'Identifier' && typeof node.name === 'string') {
      const canonical = resolveTag(node.name).canonical;

      return REFRESH_ICON_NAMES.has(canonical) ? canonical : null;
    }

    const literal = staticStringOf(node);

    return literal !== null && REFRESH_ICON_NAMES.has(literal) ? literal : null;
  }

  /**
   * Validates a completed `BlockScope` and emits `mechane/max-blocks-per-view` if any view branch exceeds
   * `SECTIONS_MAX`.
   *
   * @param {BlockScope} scope Completed block scope.
   */
  function flushBlockScope(scope) {
    const branches =
      scope.returnBranches.length > 0
        ? scope.returnBranches.map((branch) => [...scope.bodyOffsets, ...branch])
        : [scope.bodyOffsets];

    for (const offsets of branches) {
      if (offsets.length > SECTIONS_MAX) {
        const line = lineOf(source, offsets[SECTIONS_MAX] ?? 0);

        if (!reportedBlockLines.has(line)) {
          reportedBlockLines.add(line);
          errors.push({
            file: rel,
            line,
            rule: 'mechane/max-blocks-per-view',
            message: `Found ${offsets.length} stacked blocks in one view (max ${SECTIONS_MAX}). Fix: Move additional blocks into WorkspacePage body={{ kind: 'tabs', ... }} or separate sidebar routes.`,
          });
        }
      }
    }
  }

  /**
   * Unwraps a TypeScript assertion expression (`as const`, `satisfies ...`, parenthesized expression) to its inner AST
   * node.
   *
   * @param {unknown} rawExpr Expression AST node.
   * @returns {AstNode | null} Inner expression AST node or null.
   */
  function unwrapExpression(rawExpr) {
    let current = toNode(rawExpr);

    while (
      current !== null &&
      (current.type === 'TSAsExpression' ||
        current.type === 'TSSatisfiesExpression' ||
        current.type === 'TSTypeAssertion' ||
        current.type === 'ParenthesizedExpression')
    ) {
      current = toNode(current.expression);
    }

    return current;
  }

  /**
   * Returns true when an expression resolves (directly or through local const bindings) to a `tableColumns.*(...)` call.
   *
   * @param {unknown} rawExpr Candidate AST expression.
   * @param {ReadonlySet<string>} [shadowedLocals] Shadowed local identifiers.
   * @param {ReadonlyMap<string, ResolvedSymbol>} [symbolAliases] Locally aliased elements symbols.
   * @param {ReadonlyMap<string, AstNode>} [varInits] In-scope variable initializers.
   * @param {Set<string>} [seenVars] Cycle guard for identifier resolution.
   * @returns {boolean} Whether the expression evaluates to a `tableColumns.*(...)` call.
   */
  function resolvesToTableColumnCall(rawExpr, shadowedLocals, symbolAliases, varInits, seenVars) {
    const node = unwrapExpression(rawExpr);

    if (node === null) {
      return false;
    }

    if (node.type === 'CallExpression') {
      const resolvedCallee = resolveExprSymbol(node.callee, shadowedLocals, symbolAliases);

      return resolvedCallee.fromElements && resolvedCallee.canonical.startsWith('tableColumns.');
    }

    if (node.type === 'Identifier' && typeof node.name === 'string' && varInits !== undefined) {
      const visited = seenVars ?? new Set();

      if (visited.has(node.name)) {
        return false;
      }

      visited.add(node.name);
      const target = varInits.get(node.name);

      return (
        target !== undefined && resolvesToTableColumnCall(target, shadowedLocals, symbolAliases, varInits, visited)
      );
    }

    return false;
  }

  /**
   * Returns true if an `ObjectExpression` spreads a `tableColumns.*(...)` call (e.g. `{ ...tableColumns.text(...), cell }`).
   *
   * @param {AstNode} objNode Candidate `ObjectExpression`.
   * @param {ReadonlySet<string>} [shadowedLocals] Shadowed local identifiers.
   * @param {ReadonlyMap<string, ResolvedSymbol>} [symbolAliases] Locally aliased elements symbols.
   * @param {ReadonlyMap<string, AstNode>} [varInits] In-scope variable initializers.
   * @returns {boolean} Whether any spread property originates from `tableColumns.*`.
   */
  function objectSpreadsTableColumn(objNode, shadowedLocals, symbolAliases, varInits) {
    return toNodeArray(objNode.properties).some(
      (prop) =>
        prop.type === 'SpreadElement' &&
        resolvesToTableColumnCall(prop.argument, shadowedLocals, symbolAliases, varInits),
    );
  }

  /**
   * Reports a `mechane/closed-page-body` error if a raw or spread-forged column object defines a custom `cell` property.
   *
   * @param {AstNode} objNode Column `ObjectExpression`.
   * @param {number} fallbackOffset Fallback source offset for diagnostics.
   */
  function checkRawColumnCell(objNode, fallbackOffset) {
    if (isInternalFile || objNode.type !== 'ObjectExpression') {
      return;
    }

    const cellProp = objectPropertyNode(objNode, 'cell');

    if (cellProp === null) {
      return;
    }

    const elOffset = typeof objNode.start === 'number' ? objNode.start : fallbackOffset;

    if (checkedRawColumnCellOffsets.has(elOffset)) {
      return;
    }

    checkedRawColumnCellOffsets.add(elOffset);
    errors.push({
      file: rel,
      line: lineOf(source, elOffset),
      rule: 'mechane/closed-page-body',
      message:
        'Avoid raw table column objects with bespoke `cell` renderers. Fix: Use branded `tableColumns.*` factories (primary, text, status, percent, bar, progress, benchmark, outcomeStrip, metric, number, duration, currency, timestamp, link) or audited `tableColumns.unsafeCell`.',
    });
  }

  /**
   * Extracts the column spec `ObjectExpression` from a `tableColumns.*(...)` call or plain column object literal.
   *
   * @param {unknown} rawElement Array element AST node.
   * @param {ReadonlySet<string>} [shadowedLocals] Shadowed local identifiers.
   * @param {ReadonlyMap<string, ResolvedSymbol>} [symbolAliases] Locally aliased elements symbols.
   * @param {boolean} [allowPlainObject] Whether plain column-shaped object literals should match.
   * @param {ReadonlyMap<string, AstNode>} [varInits] In-scope variable initializers.
   * @returns {AstNode | null} Column spec object expression or null when not a column definition.
   */
  function extractColumnSpecObject(rawElement, shadowedLocals, symbolAliases, allowPlainObject = true, varInits) {
    const node = unwrapExpression(rawElement);

    if (node === null) {
      return null;
    }

    if (node.type === 'CallExpression') {
      const resolvedCallee = resolveExprSymbol(node.callee, shadowedLocals, symbolAliases);

      if (resolvedCallee.fromElements && resolvedCallee.canonical.startsWith('tableColumns.')) {
        return unwrapExpression(toNodeArray(node.arguments).at(0));
      }

      return null;
    }

    if (node.type === 'ObjectExpression') {
      if (objectSpreadsTableColumn(node, shadowedLocals, symbolAliases, varInits)) {
        return node;
      }

      if (
        allowPlainObject &&
        objectPropertyNode(node, 'id') !== null &&
        objectPropertyNode(node, 'label') !== null &&
        objectHasAnyKey(node, COLUMN_OBJECT_IDENTIFYING_KEYS)
      ) {
        return node;
      }
    }

    return null;
  }

  /**
   * Checks a static column label for conciseness (`<= MAX_COLUMN_LABEL_CHARS`).
   *
   * @param {AstNode} specObj Column spec `ObjectExpression`.
   * @param {number} fallbackOffset Fallback source offset for diagnostics.
   */
  function checkColumnLabelLength(specObj, fallbackOffset) {
    const labelProp = objectPropertyNode(specObj, 'label');

    if (labelProp === null) {
      return;
    }

    const labelOffset = typeof labelProp.start === 'number' ? labelProp.start : fallbackOffset;

    if (checkedColumnLabelOffsets.has(labelOffset)) {
      return;
    }

    checkedColumnLabelOffsets.add(labelOffset);
    const label = staticStringOf(labelProp.value);

    if (label !== null && label.trim().length > MAX_COLUMN_LABEL_CHARS) {
      errors.push({
        file: rel,
        line: lineOf(source, labelOffset),
        rule: 'mechane/concise-ui-labels',
        message: `Column label "${label.trim()}" is ${label.trim().length} chars (max ${MAX_COLUMN_LABEL_CHARS}). Fix: Shorten the column label to <= ${MAX_COLUMN_LABEL_CHARS} chars so table headers never wrap or truncate.`,
      });
    }
  }

  /**
   * Flags duplicate literal `id` strings inside `tabs`, `items`, `columns`, `filters`, or `actions` array literals
   * with `@mechane-ai/elements` provenance.
   *
   * @param {unknown} rawArrayExpr Candidate `ArrayExpression` (optionally wrapped in TS assertions).
   * @param {string} containerName Property, prop, or variable name (`tabs`, `items`, `columns`, `filters`, `actions`).
   * @param {ReadonlySet<string>} [shadowedLocals] Shadowed local identifiers.
   * @param {ReadonlyMap<string, ResolvedSymbol>} [symbolAliases] Locally aliased elements symbols.
   */
  function checkDuplicateDescriptorIds(rawArrayExpr, containerName, shadowedLocals, symbolAliases) {
    if (!hasElementsImport) {
      return;
    }

    const arrayNode = unwrapExpression(rawArrayExpr);

    if (arrayNode === null || arrayNode.type !== 'ArrayExpression') {
      return;
    }

    const arrayStart = typeof arrayNode.start === 'number' ? arrayNode.start : 0;

    if (checkedDuplicateIdOffsets.has(arrayStart)) {
      return;
    }

    checkedDuplicateIdOffsets.add(arrayStart);
    /** @type {Set<string>} */
    const seenIds = new Set();

    for (const element of toNodeArray(arrayNode.elements)) {
      const unwrapped = unwrapExpression(element);

      if (unwrapped === null) {
        continue;
      }

      /** @type {AstNode | null} */
      let specObj = null;

      if (unwrapped.type === 'ObjectExpression') {
        specObj = unwrapped;
      } else if (unwrapped.type === 'CallExpression') {
        const resolvedCallee = resolveExprSymbol(unwrapped.callee, shadowedLocals, symbolAliases);

        if (resolvedCallee.fromElements && resolvedCallee.canonical.startsWith('tableColumns.')) {
          const firstArg = unwrapExpression(toNodeArray(unwrapped.arguments).at(0));

          if (firstArg !== null && firstArg.type === 'ObjectExpression') {
            specObj = firstArg;
          }
        }
      }

      if (specObj === null) {
        continue;
      }

      const idProp = objectPropertyNode(specObj, 'id');

      if (idProp === null) {
        continue;
      }

      const idValue = staticStringOf(idProp.value);

      if (idValue === null) {
        continue;
      }

      if (seenIds.has(idValue)) {
        const dupOffset = typeof idProp.start === 'number' ? idProp.start : arrayStart;

        errors.push({
          file: rel,
          line: lineOf(source, dupOffset),
          rule: 'mechane/no-duplicate-descriptor-id',
          message: `Duplicate descriptor id "${idValue}" in "${containerName}" array. Fix: Give every descriptor in "${containerName}" a unique literal id string.`,
        });
      } else {
        seenIds.add(idValue);
      }
    }
  }

  /**
   * Checks an elements action/navigation descriptor object or array of descriptor objects for inline `async` sync
   * handlers (`onSelect`, `onNavigate`, or `kind: 'local'` `onAction`), resolving local variable references inside
   * elements JSX props.
   *
   * @param {unknown} rawExpr Candidate ObjectExpression, ArrayExpression, or Identifier.
   * @param {number} fallbackOffset Source offset fallback.
   * @param {ReadonlyMap<string, AstNode>} [varInits] In-scope variable initializers.
   * @param {Set<string>} [seenVars] Cycle guard for variable lookups.
   */
  function checkAsyncSyncActionDescriptor(rawExpr, fallbackOffset, varInits, seenVars) {
    if (!hasElementsImport) {
      return;
    }

    const expr = unwrapExpression(rawExpr);

    if (expr === null) {
      return;
    }

    if (expr.type === 'Identifier' && typeof expr.name === 'string' && varInits !== undefined) {
      const visited = seenVars ?? new Set();

      if (visited.has(expr.name)) {
        return;
      }

      visited.add(expr.name);
      const target = varInits.get(expr.name);

      if (target !== undefined) {
        checkAsyncSyncActionDescriptor(target, fallbackOffset, varInits, visited);
      }

      return;
    }

    if (expr.type === 'ArrayExpression') {
      for (const element of toNodeArray(expr.elements)) {
        checkAsyncSyncActionDescriptor(element, fallbackOffset, varInits, seenVars);
      }

      return;
    }

    if (expr.type !== 'ObjectExpression') {
      return;
    }

    const objKind = objectPropertyString(expr, 'kind');

    for (const prop of toNodeArray(expr.properties)) {
      if (prop.type !== 'Property') {
        continue;
      }

      const propKey = propertyKeyName(prop);
      const isSyncProp = SYNC_LOCAL_ACTION_PROPS.has(propKey) || (propKey === 'onAction' && objKind === 'local');

      if (isSyncProp && isAsyncFunctionNode(prop.value)) {
        const propOffset = typeof prop.start === 'number' ? prop.start : fallbackOffset;

        if (!checkedAsyncActionOffsets.has(propOffset)) {
          checkedAsyncActionOffsets.add(propOffset);
          errors.push({
            file: rel,
            line: lineOf(source, propOffset),
            rule: 'mechane/no-async-sync-action',
            message: `Synchronous local action "${propKey}" must not use an inline async function. Fix: Use a PageAction with kind: 'mutate' or <MutationButton> so pending lock and error handling are managed automatically.`,
          });
        }
      }
    }
  }

  /**
   * Checks a static array of column definitions against `MAX_TABLE_COLUMNS` (excluding `isSecondary: true` columns)
   * and rejects raw or spread-forged column objects defining custom `cell` renderers.
   *
   * @param {unknown} rawArrayExpr Candidate `ArrayExpression` (optionally wrapped in `as const` / `satisfies` or local identifier).
   * @param {boolean} isExplicitColumnsProp True when passed via a `columns` prop/property on an elements host or surface.
   * @param {ReadonlySet<string>} [shadowedLocals] Shadowed local identifiers.
   * @param {ReadonlyMap<string, ResolvedSymbol>} [symbolAliases] Locally aliased elements symbols.
   * @param {ReadonlyMap<string, AstNode>} [varInits] In-scope variable initializers.
   * @param {Set<string>} [seenVars] Cycle guard for variable lookups.
   */
  function checkColumnArray(rawArrayExpr, isExplicitColumnsProp, shadowedLocals, symbolAliases, varInits, seenVars) {
    if (!hasElementsImport) {
      return;
    }

    const unwrapped = unwrapExpression(rawArrayExpr);

    if (unwrapped === null) {
      return;
    }

    if (unwrapped.type === 'Identifier' && typeof unwrapped.name === 'string' && varInits !== undefined) {
      const visited = seenVars ?? new Set();

      if (visited.has(unwrapped.name)) {
        return;
      }

      visited.add(unwrapped.name);
      const target = varInits.get(unwrapped.name);

      if (target !== undefined) {
        checkColumnArray(target, isExplicitColumnsProp, shadowedLocals, symbolAliases, varInits, visited);
      }

      return;
    }

    const arrayNode = unwrapped;

    if (arrayNode.type !== 'ArrayExpression') {
      return;
    }

    const arrayStart = typeof arrayNode.start === 'number' ? arrayNode.start : 0;
    const elements = toNodeArray(arrayNode.elements);

    if (!isInternalFile) {
      for (const element of elements) {
        if (element.type === 'SpreadElement') {
          if (isExplicitColumnsProp) {
            checkColumnArray(element.argument, true, shadowedLocals, symbolAliases, varInits, seenVars);
          }

          continue;
        }

        const unwrappedEl = unwrapExpression(element);
        const resolvedEl =
          unwrappedEl?.type === 'Identifier' && typeof unwrappedEl.name === 'string' && varInits !== undefined
            ? unwrapExpression(varInits.get(unwrappedEl.name))
            : unwrappedEl;

        if (
          resolvedEl?.type === 'ObjectExpression' &&
          (isExplicitColumnsProp || objectSpreadsTableColumn(resolvedEl, shadowedLocals, symbolAliases, varInits))
        ) {
          const elOffset = typeof unwrappedEl?.start === 'number' ? unwrappedEl.start : arrayStart;

          checkRawColumnCell(resolvedEl, elOffset);
        }
      }
    }

    if (checkedColumnArrayOffsets.has(arrayStart)) {
      return;
    }

    const columnSpecs = elements
      .map((element) =>
        extractColumnSpecObject(element, shadowedLocals, symbolAliases, isExplicitColumnsProp, varInits),
      )
      .filter((spec) => spec !== null);

    if (!isExplicitColumnsProp && columnSpecs.length < MIN_COLUMN_ARRAY_MATCHES) {
      return;
    }

    checkedColumnArrayOffsets.add(arrayStart);
    checkDuplicateDescriptorIds(arrayNode, 'columns', shadowedLocals, symbolAliases);

    let primaryCount = 0;

    for (const spec of columnSpecs) {
      checkColumnLabelLength(spec, arrayStart);
      const secondaryProp = objectPropertyNode(spec, 'isSecondary');
      const secondaryVal = unwrapExpression(secondaryProp?.value);
      const isSecondary = secondaryVal?.type === 'Literal' && secondaryVal.value === true;

      if (!isSecondary) {
        primaryCount += 1;
      }
    }

    if (primaryCount > MAX_TABLE_COLUMNS) {
      errors.push({
        file: rel,
        line: lineOf(source, arrayStart),
        rule: 'mechane/max-table-columns',
        message: `Table defines ${primaryCount} non-secondary columns (max ${MAX_TABLE_COLUMNS}). Fix: Mark overflow columns isSecondary: true or move secondary attributes to RecordPage <Details>.`,
      });
    }
  }

  /**
   * Collects every `ObjectExpression` reachable from a JSX spread attribute or `createElement` props argument,
   * unwrapping TS assertions/parens, conditional and logical branches, local `const` identifiers, and nested spreads.
   *
   * @param {unknown} rawExpr Candidate spread or props expression.
   * @param {ReadonlyMap<string, AstNode>} [varInits] In-scope variable initializers.
   * @param {Set<string>} [seenVars] Cycle guard for variable lookups.
   * @param {boolean} [isResolvedRef] True when resolved from a local variable reference.
   * @returns {ReadonlyArray<{ readonly obj: AstNode; readonly isResolvedRef: boolean }>} Reachable object literals.
   */
  function collectSpreadObjectExpressions(rawExpr, varInits, seenVars, isResolvedRef = false) {
    const node = unwrapExpression(rawExpr);

    if (node === null) {
      return [];
    }

    if (node.type === 'ObjectExpression') {
      /** @type {Array<{ readonly obj: AstNode; readonly isResolvedRef: boolean }>} */
      const results = [{ obj: node, isResolvedRef }];

      for (const prop of toNodeArray(node.properties)) {
        if (prop.type === 'SpreadElement') {
          results.push(...collectSpreadObjectExpressions(prop.argument, varInits, seenVars, isResolvedRef));
        }
      }

      return results;
    }

    if (node.type === 'ConditionalExpression') {
      return [
        ...collectSpreadObjectExpressions(node.consequent, varInits, seenVars, isResolvedRef),
        ...collectSpreadObjectExpressions(node.alternate, varInits, seenVars, isResolvedRef),
      ];
    }

    if (node.type === 'LogicalExpression') {
      return [
        ...collectSpreadObjectExpressions(node.left, varInits, seenVars, isResolvedRef),
        ...collectSpreadObjectExpressions(node.right, varInits, seenVars, isResolvedRef),
      ];
    }

    if (node.type === 'Identifier' && typeof node.name === 'string' && varInits !== undefined) {
      const visited = seenVars ?? new Set();

      if (visited.has(node.name)) {
        return [];
      }

      visited.add(node.name);
      const target = varInits.get(node.name);

      return target === undefined ? [] : collectSpreadObjectExpressions(target, varInits, visited, true);
    }

    return [];
  }

  /**
   * Checks a single consumer prop (from a JSX attribute, JSX spread object, or `createElement` props object) for
   * reserved markers, style/className overrides, inline styles, and removed 0.131.0 page/shell props.
   *
   * @param {{
   *   readonly attrName: string;
   *   readonly valueNode: unknown;
   *   readonly propOffset: number;
   *   readonly rawTag: string;
   *   readonly canonical: string;
   *   readonly fromElements: boolean;
   *   readonly checkClassAndStyle: boolean;
   * }} entry Prop descriptor to inspect.
   */
  function checkConsumerPropEntry({
    attrName,
    valueNode,
    propOffset,
    rawTag,
    canonical,
    fromElements,
    checkClassAndStyle,
  }) {
    if (!isInternalFile) {
      if (attrName.startsWith('data-mechane-')) {
        errors.push({
          file: rel,
          line: lineOf(source, propOffset),
          rule: 'mechane/no-reserved-markers',
          message: `Do not author reserved attribute "${attrName}" in consumer code. Fix: Remove "${attrName}"; ${displayPackage} owns all data-mechane-* markers.`,
        });
      }

      if (attrName === 'xstyle' || attrName === 'css') {
        errors.push({
          file: rel,
          line: lineOf(source, propOffset),
          rule: 'mechane/no-style-override',
          message: `Avoid style override prop "${attrName}" on <${rawTag}>. Fix: Remove "${attrName}" and rely on ${displayPackage} surface ownership.`,
        });
      }

      if (attrName === 'hideTitle') {
        errors.push({
          file: rel,
          line: lineOf(source, propOffset),
          rule: 'mechane/closed-page-body',
          message: `hideTitle is removed in ${displayPackage} 0.131.0. Fix: Remove hideTitle; standalone charts always render their title bar, and sole-surface tabs own their heading automatically.`,
        });
      }

      if (fromElements && canonical === 'SidebarSwitcher' && attrName === 'eyebrow') {
        errors.push({
          file: rel,
          line: lineOf(source, propOffset),
          rule: 'mechane/closed-page-body',
          message:
            'SidebarSwitcher.eyebrow is removed. Fix: Remove eyebrow; AppShell/MechaneApp derives the product label automatically.',
        });
      }

      if (fromElements && canonical === 'AppShell' && LEGACY_APP_SHELL_PROPS.has(attrName)) {
        errors.push({
          file: rel,
          line: lineOf(source, propOffset),
          rule: 'mechane/closed-page-body',
          message: `AppShell.${attrName} is removed. Fix: Pass coupled navigation={{ kind: 'single' | 'areas', ... }} (or use <MechaneApp>) so rail and sidebar stay locked together.`,
        });
      }

      if (fromElements && CLOSED_PAGE_COMPONENTS.has(canonical) && REMOVED_PAGE_PROPS.has(attrName)) {
        errors.push({
          file: rel,
          line: lineOf(source, propOffset),
          rule: 'mechane/closed-page-body',
          message: `<${canonical}> no longer accepts legacy "${attrName}". Fix: Pass closed surface descriptors via body={{ kind: 'single' | 'tabs' | 'route-tabs', ... }}.`,
        });
      }
    }

    if (checkClassAndStyle && attrName === 'className') {
      const classText = staticStringOf(valueNode);

      if (classText !== null) {
        const adhocClasses = classText
          .trim()
          .split(/\s+/)
          .filter((token) => ADHOC_LAYOUT_CLASS_RE.test(token));

        if (adhocClasses.length > 0) {
          errors.push({
            file: rel,
            line: lineOf(source, propOffset),
            rule: 'mechane/no-adhoc-layout-classname',
            message: `Avoid ad-hoc layout utility class(es) "${adhocClasses.join(' ')}" in className. Fix: Remove "${adhocClasses.join(' ')}" and compose ${displayPackage} surfaces directly.`,
          });
        } else if (!isInternalFile && classText.trim().length > 0) {
          errors.push({
            file: rel,
            line: lineOf(source, propOffset),
            rule: 'mechane/no-style-override',
            message: `Avoid consumer className="${classText.trim()}" override in mechane views. Fix: Remove className and use ${displayPackage} components.`,
          });
        }
      } else if (!isInternalFile) {
        errors.push({
          file: rel,
          line: lineOf(source, propOffset),
          rule: 'mechane/no-style-override',
          message: `Avoid dynamic className overrides in mechane views. Fix: Remove className and compose ${displayPackage} primitives.`,
        });
      }
    }

    if (checkClassAndStyle && attrName === 'style') {
      errors.push({
        file: rel,
        line: lineOf(source, propOffset),
        rule: 'mechane/no-inline-style',
        message: `Avoid inline style={...} overrides in mechane views (including CSS custom property overrides). Fix: Remove style={...} and use ${displayPackage} surfaces and tokens.`,
      });
    }
  }

  /**
   * Inspects all properties on every object literal reachable from a JSX spread attribute or `createElement` props arg.
   *
   * @param {unknown} rawExpr Spread or props AST expression.
   * @param {number} fallbackOffset Source offset of the spread or call site.
   * @param {string} rawTag Element tag or component name.
   * @param {string} canonical Resolved canonical elements component name.
   * @param {boolean} fromElements Whether the element originates from `@mechane-ai/elements`.
   * @param {ReadonlyMap<string, AstNode>} [varInits] In-scope variable initializers.
   */
  function checkSpreadPropsObject(rawExpr, fallbackOffset, rawTag, canonical, fromElements, varInits) {
    if (isInternalFile) {
      return;
    }

    const candidates = collectSpreadObjectExpressions(rawExpr, varInits);

    for (const { obj, isResolvedRef } of candidates) {
      for (const prop of toNodeArray(obj.properties)) {
        if (prop.type !== 'Property') {
          continue;
        }

        const attrName = staticPropertyKeyName(prop);

        if (attrName.length === 0) {
          continue;
        }

        const propOffset = !isResolvedRef && typeof prop.start === 'number' ? prop.start : fallbackOffset;

        checkConsumerPropEntry({
          attrName,
          valueNode: prop.value,
          propOffset,
          rawTag,
          canonical,
          fromElements,
          checkClassAndStyle: true,
        });
      }
    }
  }

  /**
   * Checks tab descriptor arrays (`tabs: [...]` or `items: [...]`) for bloated labels (`> MAX_TAB_LABEL_CHARS`).
   *
   * @param {unknown} rawArrayExpr Candidate `ArrayExpression` containing tab objects.
   */
  function checkTabLabels(rawArrayExpr) {
    const arrayNode = unwrapExpression(rawArrayExpr);

    if (arrayNode === null || arrayNode.type !== 'ArrayExpression') {
      return;
    }

    for (const element of toNodeArray(arrayNode.elements)) {
      const obj = unwrapExpression(element);

      if (obj === null || obj.type !== 'ObjectExpression') {
        continue;
      }

      const labelProp = objectPropertyNode(obj, 'label');
      const label = labelProp === null ? null : staticStringOf(labelProp.value);

      if (label !== null) {
        const trimmed = label.trim();
        const offset = typeof labelProp?.start === 'number' ? labelProp.start : 0;

        if (trimmed.length > MAX_TAB_LABEL_CHARS) {
          errors.push({
            file: rel,
            line: lineOf(source, offset),
            rule: 'mechane/concise-ui-labels',
            message: `Tab label "${trimmed}" is ${trimmed.length} chars (max ${MAX_TAB_LABEL_CHARS}). Fix: Shorten the tab label to <= ${MAX_TAB_LABEL_CHARS} chars.`,
          });
        }

        if (RAW_JSON_TAB_RE.test(trimmed)) {
          errors.push({
            file: rel,
            line: lineOf(source, offset),
            rule: 'mechane/no-raw-json-tab',
            message: `Do not expose a top-level "${trimmed}" tab. Fix: Remove the "${trimmed}" tab and pass rawPayload={record} to <Details items={...} rawPayload={record} /> inside a primary tab.`,
          });
        }

        if (COMPOUND_AMPERSAND_LABEL_RE.test(trimmed)) {
          errors.push({
            file: rel,
            line: lineOf(source, offset),
            rule: 'mechane/no-compound-nav-label',
            message: `Avoid compound "&" navigation/tab label "${trimmed}". Fix: Choose one crisp product noun (e.g. "Config", "Standings", "Runs", "Matches").`,
          });
        }
      }
    }
  }

  /**
   * Emits `mechane/no-visible-loading-copy` if a static visible string starts with Loading / Checking / Fetching.
   *
   * @param {string} text Static visible text.
   * @param {number} offset Source offset for diagnostics.
   */
  function checkVisibleLoadingCopy(text, offset) {
    const trimmed = text.trim();

    if (trimmed.length > 0 && VISIBLE_LOADING_COPY_RE.test(trimmed)) {
      errors.push({
        file: rel,
        line: lineOf(source, offset),
        rule: 'mechane/no-visible-loading-copy',
        message: `Visible loading copy "${trimmed}" is forbidden. Fix: Remove "${trimmed}" and render geometry-matching placeholders via <ReadView placeholder={<DataTablePlaceholder />} ... /> or <DetailsPlaceholder />.`,
      });
    }
  }

  /**
   * Emits `mechane/no-narrating-ui-copy` if static copy contains instructional filler like "Click any row…".
   *
   * @param {string} text Static copy string.
   * @param {number} offset Source offset for diagnostics.
   */
  function checkNarratingCopy(text, offset) {
    const trimmed = text.trim();

    if (trimmed.length > 0 && NARRATING_UI_COPY_RE.test(trimmed)) {
      errors.push({
        file: rel,
        line: lineOf(source, offset),
        rule: 'mechane/no-narrating-ui-copy',
        message: `Remove instructional UI filler "${trimmed.slice(0, 64)}". Fix: Delete the instructional sentence and let clickable rows, Freshness, and typed controls speak for themselves.`,
      });
    }
  }

  /**
   * Checks a `secondary` prop/property AST value for direct prose field accesses.
   *
   * @param {unknown} rawValue Expression AST node for `secondary`.
   * @param {number} offset Source offset for diagnostics.
   */
  function checkSecondaryProse(rawValue, offset) {
    if (checkedSecondaryOffsets.has(offset)) {
      return;
    }

    checkedSecondaryOffsets.add(offset);
    const proseField = findProseMemberAccess(rawValue);

    if (proseField !== null) {
      errors.push({
        file: rel,
        line: lineOf(source, offset),
        rule: 'mechane/no-prose-in-table-secondary',
        message: `Table secondary text accesses prose field ".${proseField}". Fix: Replace ".${proseField}" with a short identifier or metadata field and move prose to RecordPage.View <Details>.`,
      });
    }
  }

  /**
   * Checks an `ObjectExpression` that represents an action/menu spec for forbidden refresh labels or icons.
   *
   * @param {AstNode} objExpr ObjectExpression node.
   * @param {number} startOffset Source offset for diagnostics.
   */
  function checkActionSpecObject(objExpr, startOffset) {
    for (const prop of toNodeArray(objExpr.properties)) {
      if (prop.type === 'Property') {
        const keyName = propertyKeyName(prop);
        const propStart = typeof prop.start === 'number' ? prop.start : startOffset;

        if (ACTION_LABEL_KEYS.has(keyName)) {
          const labelVal = staticStringOf(prop.value);

          if (labelVal !== null && isForbiddenRefreshText(labelVal)) {
            errors.push({
              file: rel,
              line: lineOf(source, propStart),
              rule: 'mechane/no-refresh-button',
              message: `Manual "${labelVal}" action label is forbidden. Fix: Remove the manual Refresh action; let cached queries revalidate quietly and pass freshness={...} to surface degraded states.`,
            });
          }
        }

        if (keyName === 'icon') {
          const refreshIcon = findRefreshIconInExpr(prop.value);

          if (refreshIcon !== null) {
            errors.push({
              file: rel,
              line: lineOf(source, propStart),
              rule: 'mechane/no-refresh-button',
              message: `Manual "${refreshIcon}" action icon is forbidden. Fix: Remove the manual Refresh control; let cached queries revalidate quietly and expose Retry only inside inline failure states.`,
            });
          }
        }
      }
    }
  }

  /**
   * Walks the AST while maintaining JSX ancestor, action-prop, and view block-counting context.
   *
   * @param {unknown} rawNode Current AST node.
   * @param {WalkContext} context Current traversal context.
   */
  function walk(rawNode, context) {
    if (Array.isArray(rawNode)) {
      for (const entry of rawNode) {
        walk(entry, context);
      }

      return;
    }

    const record = toNode(rawNode);

    if (record === null) {
      return;
    }

    const startOffset = typeof record.start === 'number' ? record.start : 0;

    if (record.type === 'ImportExpression') {
      const dynamicSpec = staticStringOf(record.source);

      if (dynamicSpec !== null) {
        checkModuleSpecifier(dynamicSpec, startOffset, 'dynamic');
      }
    }

    if (record.type === 'TSImportType') {
      const importTypeSpec = staticStringOf(record.source);

      if (importTypeSpec !== null) {
        checkModuleSpecifier(importTypeSpec, startOffset, 'type');
      }
    }

    if (record.type === 'TSImportEqualsDeclaration') {
      const modRef = toNode(record.moduleReference);

      if (modRef?.type === 'TSExternalModuleReference') {
        const externalSpec = staticStringOf(modRef.expression);

        if (externalSpec !== null) {
          checkModuleSpecifier(externalSpec, startOffset, 'require');
        }
      }
    }

    const namedFn = context.ancestors.length === 0 ? extractNamedFunction(record) : null;

    if (namedFn !== null) {
      if (!isInternalFile && !hasTanstackCacheImport && !TEST_OR_STORY_RE.test(normalizedPath)) {
        const effectOffset = findEphemeralEffectFetch(namedFn.fnNode, namedFn.name);

        if (effectOffset !== null) {
          const effectLine = lineOf(source, effectOffset);

          reportedFetchLines.add(effectLine);
          errors.push({
            file: rel,
            line: effectLine,
            rule: 'mechane/no-ephemeral-page-fetch',
            message:
              'Avoid ephemeral useEffect(fetch/authFetch) + useState page fetches. Fix: Move HTTP calls into your app typed SDK/data module (e.g. src/api/ or src/data/) backed by @tanstack/db or @tanstack/query-core so routes stay cached across navigation.',
          });
        }
      }

      const fnScope = createBlockScope();
      const paramShadowed = new Set(context.shadowedLocals);
      const paramAliases = new Map(context.symbolAliases);
      const paramVarInits = new Map(context.varInits);
      /** @type {Set<string>} */
      const paramNames = new Set();

      for (const param of toNodeArray(namedFn.fnNode.params)) {
        collectPatternIdentifiers(param, paramNames);
      }

      for (const paramName of paramNames) {
        paramShadowed.add(paramName);
        paramAliases.delete(paramName);
        paramVarInits.delete(paramName);
      }

      const fnBody = toNode(namedFn.fnNode.body);
      const fnBindings =
        fnBody?.type === 'BlockStatement'
          ? collectScopeBindings(toNodeArray(fnBody.body), paramShadowed, paramAliases, paramVarInits)
          : { shadowedLocals: paramShadowed, symbolAliases: paramAliases, varInits: paramVarInits };

      walk(namedFn.fnNode.body, {
        ancestors: [],
        inActionProp: false,
        inHeaderSlot: false,
        inElementsJsx: false,
        inElementsJsxProp: false,
        blockScope: fnScope,
        shadowedLocals: fnBindings.shadowedLocals,
        symbolAliases: fnBindings.symbolAliases,
        varInits: fnBindings.varInits,
      });
      flushBlockScope(fnScope);

      return;
    }

    if (record.type === 'ArrowFunctionExpression' || record.type === 'FunctionExpression') {
      /** @type {Set<string>} */
      const paramNames = new Set();

      for (const param of toNodeArray(record.params)) {
        collectPatternIdentifiers(param, paramNames);
      }

      const nextShadowed = new Set(context.shadowedLocals);
      const nextAliases = new Map(context.symbolAliases);
      const nextVarInits = new Map(context.varInits);

      for (const paramName of paramNames) {
        nextShadowed.add(paramName);
        nextAliases.delete(paramName);
        nextVarInits.delete(paramName);
      }

      walk(record.body, {
        ...context,
        shadowedLocals: nextShadowed,
        symbolAliases: nextAliases,
        varInits: nextVarInits,
      });

      return;
    }

    if (record.type === 'BlockStatement') {
      const blockBindings = collectScopeBindings(
        toNodeArray(record.body),
        context.shadowedLocals,
        context.symbolAliases,
        context.varInits,
      );

      walk(record.body, {
        ...context,
        shadowedLocals: blockBindings.shadowedLocals,
        symbolAliases: blockBindings.symbolAliases,
        varInits: blockBindings.varInits,
      });

      return;
    }

    if (record.type === 'ArrayExpression') {
      checkColumnArray(record, false, context.shadowedLocals, context.symbolAliases, context.varInits);
    }

    if (record.type === 'ReturnStatement' && context.ancestors.length === 0) {
      /** @type {number[]} */
      const branch = [];

      context.blockScope.returnBranches.push(branch);
      walk(record.argument, { ...context, blockScope: { ...context.blockScope, activeBranch: branch } });

      return;
    }

    if (record.type === 'Property') {
      const keyName = propertyKeyName(record);
      const valueNode = unwrapExpression(record.value);

      if (hasElementsImport && context.inElementsJsxProp && DESCRIPTOR_ARRAY_KEYS.has(keyName)) {
        const resolvedTarget =
          valueNode?.type === 'Identifier' && typeof valueNode.name === 'string'
            ? context.varInits.get(valueNode.name)
            : valueNode;

        if (resolvedTarget !== undefined && resolvedTarget !== null) {
          checkDuplicateDescriptorIds(resolvedTarget, keyName, context.shadowedLocals, context.symbolAliases);
        }
      }

      if (hasElementsImport && keyName === 'columns' && valueNode !== null) {
        checkColumnArray(
          valueNode,
          context.inElementsJsxProp,
          context.shadowedLocals,
          context.symbolAliases,
          context.varInits,
        );
      }

      if (keyName === 'tabs' && valueNode?.type === 'ArrayExpression') {
        checkTabLabels(valueNode);

        for (const tabElement of toNodeArray(valueNode.elements)) {
          const tabScope = createBlockScope();

          walk(tabElement, { ...context, blockScope: tabScope });
          flushBlockScope(tabScope);
        }

        return;
      }

      if (keyName === 'items' && valueNode?.type === 'ArrayExpression') {
        const items = toNodeArray(valueNode.elements);
        const looksLikeTabs =
          items.length > 0 &&
          items.every((item) => {
            const obj = unwrapExpression(item);

            return (
              obj !== null &&
              obj.type === 'ObjectExpression' &&
              objectPropertyNode(obj, 'id') !== null &&
              objectPropertyNode(obj, 'label') !== null &&
              (objectPropertyNode(obj, 'content') !== null || objectPropertyNode(obj, 'href') !== null)
            );
          });

        if (looksLikeTabs) {
          checkTabLabels(valueNode);
        }
      }
    }

    if (record.type === 'ObjectExpression') {
      const isInsideErrorBoundary = context.ancestors.includes('EmptyState') || context.ancestors.includes('ReadView');

      if (!isInsideErrorBoundary && (context.inActionProp || objectHasAnyKey(record, ACTION_OBJECT_KEYS))) {
        checkActionSpecObject(record, startOffset);
      }

      if (hasElementsImport && context.inElementsJsxProp) {
        checkAsyncSyncActionDescriptor(record, startOffset, context.varInits);
      }

      if (
        !isInternalFile &&
        hasElementsImport &&
        objectPropertyNode(record, 'cell') !== null &&
        objectSpreadsTableColumn(record, context.shadowedLocals, context.symbolAliases, context.varInits)
      ) {
        checkRawColumnCell(record, startOffset);
      }

      if (objectHasAnyKey(record, COLUMN_OBJECT_KEYS)) {
        const secondaryProp = objectPropertyNode(record, 'secondary');

        if (secondaryProp !== null) {
          const secStart = typeof secondaryProp.start === 'number' ? secondaryProp.start : startOffset;

          checkSecondaryProse(secondaryProp.value, secStart);
        }

        if (
          objectPropertyNode(record, 'id') !== null &&
          objectPropertyNode(record, 'label') !== null &&
          objectHasAnyKey(record, COLUMN_OBJECT_IDENTIFYING_KEYS)
        ) {
          checkColumnLabelLength(record, startOffset);
        }
      }
    }

    if (record.type === 'CallExpression') {
      const { name, objectName } = readCalleeName(record.callee);
      const resolvedCallee = resolveExprSymbol(record.callee, context.shadowedLocals, context.symbolAliases);

      if (name === 'require' && objectName === '' && !context.shadowedLocals.has('require')) {
        const requireArg = toNodeArray(record.arguments).at(0);
        const requireSpec = staticStringOf(requireArg);

        if (requireSpec !== null) {
          checkModuleSpecifier(requireSpec, startOffset, 'require');
        }
      }

      if (!isInternalFile && isStylexColorFactoryCall(record.callee, context.shadowedLocals)) {
        for (const arg of toNodeArray(record.arguments)) {
          checkRawHexColorNode(arg, startOffset, context.varInits);
        }
      }

      if (isUiFetchRestrictedPath && FETCH_CALLEE_NAMES.has(name) && GLOBAL_FETCH_OBJECTS.has(objectName)) {
        const fetchLine = lineOf(source, startOffset);

        if (!reportedFetchLines.has(fetchLine)) {
          reportedFetchLines.add(fetchLine);
          errors.push({
            file: rel,
            line: fetchLine,
            rule: 'mechane/no-ephemeral-page-fetch',
            message: `Avoid raw ${name}(...) calls inside pages/ or components/. Fix: Move HTTP calls into your app typed SDK/data module (e.g. src/api/, src/data/, or src/stores/) backed by a persistent store, and trigger writes with MutationButton or PageAction { kind: 'mutate' }.`,
          });
        }
      }

      if (resolvedCallee.fromElements && resolvedCallee.canonical === 'collectionSurface') {
        const firstArg = unwrapExpression(toNodeArray(record.arguments).at(0));
        const columnsProp = objectPropertyNode(firstArg, 'columns');

        if (columnsProp !== null) {
          checkColumnArray(columnsProp.value, true, context.shadowedLocals, context.symbolAliases, context.varInits);
        }
      }

      if (resolvedCallee.fromElements && resolvedCallee.canonical === 'createQueryCodec') {
        const firstArg = unwrapExpression(toNodeArray(record.arguments).at(0));
        const filtersProp = objectPropertyNode(firstArg, 'filters');

        if (filtersProp !== null) {
          checkDuplicateDescriptorIds(filtersProp.value, 'filters', context.shadowedLocals, context.symbolAliases);
        }
      }

      if (resolvedCallee.fromElements && resolvedCallee.canonical.startsWith('tableColumns.')) {
        const calleeMethod = resolvedCallee.canonical.slice('tableColumns.'.length);
        const args = toNodeArray(record.arguments);
        const firstArg = args.at(0);

        if (calleeMethod === 'unsafeCell') {
          unsafeRefs.push({ file: rel, line: lineOf(source, startOffset) });
          const reasonProp = objectPropertyNode(firstArg, 'reason');

          if (reasonProp === null || !isValidStaticReason(reasonProp.value)) {
            errors.push({
              file: rel,
              line: lineOf(source, startOffset),
              rule: 'mechane/no-unsafe-without-reason',
              message: `tableColumns.unsafeCell(...) requires a static string literal reason (at least ${UNSAFE_REASON_CHARS_MIN} chars). Fix: Add a concrete reason: '...' explaining why typed tableColumns.* factories do not fit, or switch to a typed factory.`,
            });
          }
        }

        const secondaryProp = objectPropertyNode(firstArg, 'secondary');

        if (secondaryProp !== null) {
          const secStart = typeof secondaryProp.start === 'number' ? secondaryProp.start : startOffset;

          checkSecondaryProse(secondaryProp.value, secStart);
        }

        if (calleeMethod === 'text') {
          const textProp = objectPropertyNode(firstArg, 'text');
          const metricOffset = textProp === null ? null : findMetricTemplateOffset(textProp.value);

          if (metricOffset !== null) {
            errors.push({
              file: rel,
              line: lineOf(source, metricOffset),
              rule: 'mechane/prefer-metric-column',
              message:
                'tableColumns.text(...) returns a formatted numeric ratio/percent/unit template literal. Fix: Use tableColumns.percent(...), tableColumns.ratio(...), tableColumns.duration(...), tableColumns.currency(...), or tableColumns.metric(...) for right-aligned tabular numeric formatting.',
            });
          }
        }

        const specObj = unwrapExpression(firstArg);

        if (specObj !== null && specObj.type === 'ObjectExpression') {
          checkColumnLabelLength(specObj, startOffset);
        }
      }
    }

    if (record.type === 'JSXAttribute') {
      const nameRecord = toNode(record.name);
      const attrName = typeof nameRecord?.name === 'string' ? nameRecord.name : '';

      if (hasElementsImport && context.inElementsJsx) {
        const attrVal = toNode(record.value);

        if (attrVal?.type === 'JSXExpressionContainer') {
          const exprNode = unwrapExpression(attrVal.expression);
          const resolvedVar =
            exprNode?.type === 'Identifier' && typeof exprNode.name === 'string'
              ? context.varInits.get(exprNode.name)
              : undefined;

          if (DESCRIPTOR_ARRAY_KEYS.has(attrName)) {
            checkDuplicateDescriptorIds(
              resolvedVar ?? attrVal.expression,
              attrName,
              context.shadowedLocals,
              context.symbolAliases,
            );
          }

          checkAsyncSyncActionDescriptor(attrVal.expression, startOffset, context.varInits);
        }
      }

      const nextInActionProp = context.inActionProp || ACTION_PROP_NAMES.has(attrName);
      const hostTag = context.ancestors.at(-1) ?? '';
      const nextInHeaderSlot =
        context.inHeaderSlot || (PAGE_HEADER_HOST_COMPONENTS.has(hostTag) && PAGE_HEADER_SLOTS.has(attrName));

      walk(record.value, {
        ...context,
        inActionProp: nextInActionProp,
        inHeaderSlot: nextInHeaderSlot,
        inElementsJsxProp: context.inElementsJsx,
      });

      return;
    }

    if (!isInternalFile && record.type === 'CallExpression') {
      const callee = toNode(record.callee);
      const isDirectCreateElement = callee?.type === 'Identifier' && callee.name === 'createElement';
      const isMemberCreateElement =
        callee?.type === 'MemberExpression' &&
        toNode(callee.property)?.type === 'Identifier' &&
        toNode(callee.property)?.name === 'createElement';

      if (isDirectCreateElement || isMemberCreateElement) {
        const callArgs = toNodeArray(record.arguments);
        const firstArg = callArgs.at(0);
        const secondArg = callArgs.at(1);
        const tag = staticStringOf(firstArg);

        if (tag === 'style') {
          errors.push({
            file: rel,
            line: lineOf(source, typeof record.start === 'number' ? record.start : 0),
            rule: 'mechane/no-style-injection',
            message: `Avoid dynamically injecting <style> elements via createElement("style"). Fix: Compose ${displayPackage} components instead.`,
          });
        }

        if (secondArg !== undefined) {
          const resolvedType =
            tag === null
              ? resolveExprSymbol(firstArg, context.shadowedLocals, context.symbolAliases)
              : { canonical: '', fromElements: false, fromUnsafe: false };
          const rawTag = tag ?? (resolvedType.canonical.length > 0 ? resolvedType.canonical : 'Element');

          checkSpreadPropsObject(
            secondArg,
            typeof secondArg.start === 'number' ? secondArg.start : startOffset,
            rawTag,
            resolvedType.canonical,
            resolvedType.fromElements,
            context.varInits,
          );
        }
      }
    }

    if (!isInternalFile && record.type === 'AssignmentExpression') {
      const left = toNode(record.left);

      if (left?.type === 'MemberExpression') {
        const obj = toNode(left.object);

        if (obj?.type === 'MemberExpression') {
          const objProp = toNode(obj.property);

          if (objProp?.type === 'Identifier' && objProp.name === 'style') {
            errors.push({
              file: rel,
              line: lineOf(source, typeof record.start === 'number' ? record.start : 0),
              rule: 'mechane/no-style-injection',
              message: `Avoid mutating element.style.* directly in consumer code. Fix: Remove imperative style mutation and use ${displayPackage} surfaces and tokens.`,
            });
          }
        }
      }
    }

    if (record.type === 'JSXElement') {
      const opening = toNode(record.openingElement);

      if (opening === null) {
        return;
      }

      const rawTag = jsxTagName(opening.name);
      const { canonical, fromElements, fromUnsafe } = resolveTag(rawTag, context.shadowedLocals, context.symbolAliases);
      const children = toNodeArray(record.children);
      const isInsideErrorBoundary = context.ancestors.includes('EmptyState') || context.ancestors.includes('ReadView');

      if (fromElements) {
        if (
          BLOCK_COMPONENT_NAMES.has(canonical) &&
          !context.ancestors.some((ancestor) => BLOCK_COMPONENT_NAMES.has(ancestor))
        ) {
          const targetList = context.blockScope.activeBranch ?? context.blockScope.bodyOffsets;

          targetList.push(startOffset);
        }

        if (PAGE_ARCHETYPE_NAMES.has(canonical)) {
          const enclosingArchetype = context.ancestors.find((name) => PAGE_ARCHETYPE_NAMES.has(name));

          if (enclosingArchetype !== undefined) {
            errors.push({
              file: rel,
              line: lineOf(source, startOffset),
              rule: 'mechane/no-nested-page-archetypes',
              message: `Do not nest <${canonical}> inside <${enclosingArchetype}>. Fix: Keep one page archetype per route and replace the inner <${canonical}> with CollectionSection, Details, or a tab inside <${enclosingArchetype}>.`,
            });
          }
        }

        if (requiresUnsafeReasonTag(canonical, fromUnsafe)) {
          const reasonAttr = getJsxAttr(opening, 'reason');

          if (reasonAttr === undefined || !isValidStaticReason(reasonAttr.value)) {
            errors.push({
              file: rel,
              line: lineOf(source, startOffset),
              rule: 'mechane/no-unsafe-without-reason',
              message: `<${rawTag}> requires a concrete static string literal reason="..." prop (at least ${UNSAFE_REASON_CHARS_MIN} chars). Fix: Add a concrete reason="..." explaining the exception or replace <${rawTag}> with a primary mechane archetype.`,
            });
          }
        }

        for (const propName of STATIC_REASON_PROP_NAMES) {
          const attr = getJsxAttr(opening, propName);
          const attrVal = toNode(attr?.value);
          const expr = attrVal?.type === 'JSXExpressionContainer' ? attrVal.expression : undefined;

          if (objectPropertyString(expr, 'mode') === 'static') {
            const reasonProp = objectPropertyNode(expr, 'reason');

            if (reasonProp === null || !isValidStaticReason(reasonProp.value)) {
              const attrStart = typeof attr?.start === 'number' ? attr.start : startOffset;

              errors.push({
                file: rel,
                line: lineOf(source, attrStart),
                rule: 'mechane/no-unsafe-without-reason',
                message: `<${rawTag} ${propName}={{ mode: 'static', ... }}> requires a concrete static string literal reason (at least ${UNSAFE_REASON_CHARS_MIN} chars). Fix: Supply ${propName}={{ mode: 'static', reason: 'Describe why this table is static' }} or provide interactive behavior.`,
              });
            }
          }
        }

        const jsxKind = staticStringOf(getJsxAttr(opening, 'kind')?.value);

        for (const attr of toNodeArray(opening.attributes)) {
          if (attr.type !== 'JSXAttribute') {
            continue;
          }

          const attrNameRecord = toNode(attr.name);
          const attrName = typeof attrNameRecord?.name === 'string' ? attrNameRecord.name : '';
          const isSyncAttr = SYNC_LOCAL_ACTION_PROPS.has(attrName) || (attrName === 'onAction' && jsxKind === 'local');

          if (isSyncAttr && isAsyncFunctionNode(attr.value)) {
            const attrOffset = typeof attr.start === 'number' ? attr.start : startOffset;

            errors.push({
              file: rel,
              line: lineOf(source, attrOffset),
              rule: 'mechane/no-async-sync-action',
              message: `Synchronous local action prop "${attrName}" on <${rawTag}> must not use an inline async function. Fix: Use a PageAction with kind: 'mutate' or <MutationButton> so pending lock and error handling are managed automatically.`,
            });
          }
        }

        if (ACTION_BUTTON_NAMES.has(canonical) && !isInsideErrorBoundary) {
          const text = jsxStaticText(children);
          const labelAttr = getJsxAttr(opening, 'label');
          const ariaAttr = getJsxAttr(opening, 'aria-label');
          const titleAttr = getJsxAttr(opening, 'title');
          const iconAttr = getJsxAttr(opening, 'icon');
          const labelText = labelAttr === undefined ? null : staticStringOf(labelAttr.value);
          const ariaText = ariaAttr === undefined ? null : staticStringOf(ariaAttr.value);
          const titleText = titleAttr === undefined ? null : staticStringOf(titleAttr.value);
          const refreshIcon = findRefreshIconInChildren(children) ?? findRefreshIconInExpr(iconAttr?.value);

          const forbiddenText =
            (text.length > 0 && isForbiddenRefreshText(text) ? text : null) ??
            (labelText !== null && isForbiddenRefreshText(labelText) ? labelText : null) ??
            (ariaText !== null && isForbiddenRefreshText(ariaText) ? ariaText : null) ??
            (titleText !== null && isForbiddenRefreshText(titleText) ? titleText : null);

          if (forbiddenText !== null || refreshIcon !== null) {
            errors.push({
              file: rel,
              line: lineOf(source, startOffset),
              rule: 'mechane/no-refresh-button',
              message: `Manual "${forbiddenText ?? refreshIcon}" button is forbidden. Fix: Remove the manual Refresh button; let cached reads update quietly and expose Retry only inside an inline failure EmptyState or ReadView.`,
            });
          }
        }

        if (canonical === 'DataTable') {
          const queryAttr = getJsxAttr(opening, 'query');
          const queryVal = toNode(queryAttr?.value);
          const queryExpr = queryVal?.type === 'JSXExpressionContainer' ? queryVal.expression : undefined;
          const mode = objectPropertyString(queryExpr, 'mode');

          if (mode !== 'static') {
            errors.push({
              file: rel,
              line: lineOf(source, startOffset),
              rule: 'mechane/no-detached-table-query',
              message:
                'DataTable requires a static query={{ mode: "static", reason: "..." }}. Fix: Replace <DataTable> with <CollectionPage> or <CollectionSection> so search and filters fuse into the header, or pass query={{ mode: "static", reason: "..." }}.',
            });
          }
        }

        if (canonical === 'DataTableText') {
          const secondaryAttr = getJsxAttr(opening, 'secondary');

          if (secondaryAttr !== undefined) {
            const secStart = typeof secondaryAttr.start === 'number' ? secondaryAttr.start : startOffset;

            checkSecondaryProse(secondaryAttr.value, secStart);
          }
        }

        if (
          DATA_SURFACE_NAMES.has(canonical) &&
          (context.ancestors.includes('Panel') || context.ancestors.includes('UnsafePanel'))
        ) {
          errors.push({
            file: rel,
            line: lineOf(source, startOffset),
            rule: 'mechane/no-panel-card-bloat',
            message: `Do not wrap <${canonical}> inside a Panel card. Fix: Remove the wrapping Panel and render <${canonical}> directly inside WorkspacePage, CollectionPage, or RecordPage.View.`,
          });
        }

        if (canonical === 'SegmentedControl.Root') {
          const hasDynamicMap = containsMapCall(children);
          const itemCount = countMatchingJsx(children, (tag) => {
            const resolvedItem = resolveTag(tag, context.shadowedLocals, context.symbolAliases);

            return resolvedItem.fromElements && resolvedItem.canonical === 'SegmentedControl.Item';
          });
          const outOfRange = itemCount > SEGMENTED_ITEMS_MAX || (itemCount > 0 && itemCount < SEGMENTED_ITEMS_MIN);

          if (hasDynamicMap || outOfRange) {
            errors.push({
              file: rel,
              line: lineOf(source, startOffset),
              rule: 'mechane/no-segmented-control-overcrowded',
              message: `SegmentedControl must hold ${SEGMENTED_ITEMS_MIN}-${SEGMENTED_ITEMS_MAX} fixed options (no dynamic .map lists). Fix: Use 2-4 fixed <SegmentedControl.Item> options, or switch to <Combobox> or <SelectControl> from ${displayPackage}/forms.`,
            });
          }
        }

        if (context.inHeaderSlot && HEADER_BADGE_COMPONENTS.has(canonical)) {
          errors.push({
            file: rel,
            line: lineOf(source, startOffset),
            rule: 'mechane/no-header-badge-soup',
            message: `Do not render <${canonical}> inside the top page navbar/toolbar. Fix: Remove <${canonical}> from the 48px navbar and render status/badges inside <Details> in the page body (or pass freshness on the page archetype).`,
          });
        }

        if (TABLE_HOST_COMPONENTS.has(canonical)) {
          const columnsAttr = getJsxAttr(opening, 'columns');
          const columnsVal = toNode(columnsAttr?.value);

          if (columnsVal?.type === 'JSXExpressionContainer') {
            checkColumnArray(
              columnsVal.expression,
              true,
              context.shadowedLocals,
              context.symbolAliases,
              context.varInits,
            );
          }
        }

        if (canonical === 'MetricGrid') {
          const metricCount = countMatchingJsx(children, (tag) => {
            const resolvedMetric = resolveTag(tag, context.shadowedLocals, context.symbolAliases);

            return resolvedMetric.fromElements && resolvedMetric.canonical === 'Metric';
          });

          if (metricCount > MAX_METRIC_GRID_ITEMS) {
            errors.push({
              file: rel,
              line: lineOf(source, startOffset),
              rule: 'mechane/max-metric-grid-items',
              message: `MetricGrid renders ${metricCount} <Metric> items (max ${MAX_METRIC_GRID_ITEMS}). Fix: Trim <MetricGrid> to 3-5 primary metrics and move secondary stats into <Details>.`,
            });
          }
        }

        if (canonical === 'Metric') {
          const detailAttr = getJsxAttr(opening, 'detail');
          const detailVal = detailAttr === undefined ? null : staticStringOf(detailAttr.value);

          if (detailVal !== null && detailVal.trim().length > MAX_METRIC_DETAIL_CHARS) {
            const detailStart = typeof detailAttr?.start === 'number' ? detailAttr.start : startOffset;

            errors.push({
              file: rel,
              line: lineOf(source, detailStart),
              rule: 'mechane/concise-ui-labels',
              message: `Metric detail "${detailVal.trim().slice(0, 48)}" is ${detailVal.trim().length} chars (max ${MAX_METRIC_DETAIL_CHARS}). Fix: Shorten the Metric detail prop to <= ${MAX_METRIC_DETAIL_CHARS} chars.`,
            });
          }
        }

        if (canonical === 'EmptyState') {
          const bodyText = jsxStaticText(children);

          if (bodyText.length > 0) {
            checkNarratingCopy(bodyText, startOffset);

            if (bodyText.length > MAX_EMPTY_STATE_BODY_CHARS) {
              errors.push({
                file: rel,
                line: lineOf(source, startOffset),
                rule: 'mechane/concise-ui-labels',
                message: `EmptyState body is ${bodyText.length} chars (max ${MAX_EMPTY_STATE_BODY_CHARS}). Fix: Shorten the EmptyState body to a concise <= ${MAX_EMPTY_STATE_BODY_CHARS}-char explanation.`,
              });
            }
          }
        }

        if (NAV_TEXT_COMPONENTS.has(canonical)) {
          const navText = jsxStaticText(children);

          if (navText.length > MAX_NAV_LABEL_CHARS) {
            errors.push({
              file: rel,
              line: lineOf(source, startOffset),
              rule: 'mechane/concise-ui-labels',
              message: `Navigation label "${navText}" is ${navText.length} chars (max ${MAX_NAV_LABEL_CHARS}). Fix: Shorten the navigation label to <= ${MAX_NAV_LABEL_CHARS} chars so it fits on one line.`,
            });
          }
        }

        if (canonical === 'NavigationSection') {
          const labelAttr = getJsxAttr(opening, 'label');
          const sectionLabel = labelAttr === undefined ? null : staticStringOf(labelAttr.value);

          if (sectionLabel !== null && sectionLabel.trim().length > MAX_NAV_LABEL_CHARS) {
            const labelStart = typeof labelAttr?.start === 'number' ? labelAttr.start : startOffset;

            errors.push({
              file: rel,
              line: lineOf(source, labelStart),
              rule: 'mechane/concise-ui-labels',
              message: `NavigationSection label "${sectionLabel.trim()}" is ${sectionLabel.trim().length} chars (max ${MAX_NAV_LABEL_CHARS}). Fix: Shorten the NavigationSection label to <= ${MAX_NAV_LABEL_CHARS} chars.`,
            });
          }
        }

        if (canonical === 'NavigationRail') {
          const linksAttr = getJsxAttr(opening, 'links');
          const linksVal = toNode(linksAttr?.value);
          const linksExpr = linksVal?.type === 'JSXExpressionContainer' ? unwrapExpression(linksVal.expression) : null;

          if (linksExpr?.type === 'ArrayExpression') {
            const elements = toNodeArray(linksExpr.elements);
            const hasSpread = elements.some((element) => element.type === 'SpreadElement');

            if (!hasSpread && elements.length <= 1) {
              errors.push({
                file: rel,
                line: lineOf(source, startOffset),
                rule: 'mechane/no-single-icon-rail',
                message:
                  'Do not render <NavigationRail> with 1 or fewer links. Fix: Remove <NavigationRail>, omit AppShell.rail, and pass sidebarFooter={{ menu }} on <AppShell> with <SidebarSwitcher> in sidebarHeader.',
              });
            }

            for (const element of elements) {
              const obj = unwrapExpression(element);
              const labelProp = obj === null ? null : objectPropertyNode(obj, 'label');
              const navLabel = labelProp === null ? null : staticStringOf(labelProp.value);

              if (navLabel !== null && navLabel.trim().length > MAX_NAV_LABEL_CHARS) {
                const offset = typeof labelProp?.start === 'number' ? labelProp.start : startOffset;

                errors.push({
                  file: rel,
                  line: lineOf(source, offset),
                  rule: 'mechane/concise-ui-labels',
                  message: `NavigationRail link label "${navLabel.trim()}" is ${navLabel.trim().length} chars (max ${MAX_NAV_LABEL_CHARS}). Fix: Shorten the NavigationRail link label to <= ${MAX_NAV_LABEL_CHARS} chars.`,
                });
              }
            }
          }
        }

        if (canonical === 'SidebarBrand' || canonical === 'SidebarSwitcher') {
          const checkedProps = canonical === 'SidebarBrand' ? ['title', 'subtitle'] : ['title', 'eyebrow'];

          for (const propName of checkedProps) {
            const propAttr = getJsxAttr(opening, propName);

            if (propAttr === undefined) {
              continue;
            }

            const propOffset = typeof propAttr.start === 'number' ? propAttr.start : startOffset;

            if (canonical === 'SidebarBrand' && propName === 'subtitle') {
              const subtitleText = staticQuasisTextOf(propAttr.value);
              const hashMatch = subtitleText === null ? null : HEX_HASH_OR_UUID_RE.exec(subtitleText);

              if (hashMatch !== null) {
                errors.push({
                  file: rel,
                  line: lineOf(source, propOffset),
                  rule: 'mechane/concise-ui-labels',
                  message: `SidebarBrand subtitle contains raw hash or UUID "${hashMatch[0]}". Fix: Replace the subtitle with a short human-readable environment/scope name and move build/commit identifiers into <Details> or Settings.`,
                });
                continue;
              }
            }

            const propVal = staticStringOf(propAttr.value);

            if (propVal !== null && propVal.trim().length > MAX_NAV_LABEL_CHARS) {
              errors.push({
                file: rel,
                line: lineOf(source, propOffset),
                rule: 'mechane/concise-ui-labels',
                message: `${canonical} ${propName} "${propVal.trim()}" is ${propVal.trim().length} chars (max ${MAX_NAV_LABEL_CHARS}). Fix: Shorten ${canonical} ${propName} to <= ${MAX_NAV_LABEL_CHARS} chars.`,
              });
            }
          }
        }

        if (canonical === 'PageTabBar' || canonical === 'PageNavigation') {
          const itemsAttr = getJsxAttr(opening, 'items');
          const itemsVal = toNode(itemsAttr?.value);

          if (itemsVal?.type === 'JSXExpressionContainer') {
            checkTabLabels(itemsVal.expression);
          }
        }
      }

      if (isJsxFile && hasElementsImport && RAW_HTML_CONTROL_TAGS.has(rawTag)) {
        const isHiddenFileInput =
          rawTag === 'input' &&
          staticStringOf(getJsxAttr(opening, 'type')?.value) === 'file' &&
          getJsxAttr(opening, 'hidden') !== undefined;

        if (!isHiddenFileInput) {
          const tagFix = rawHtmlControlFix(rawTag, displayPackage);

          errors.push({
            file: rel,
            line: lineOf(source, startOffset),
            rule: 'mechane/no-raw-html-controls',
            message: `Avoid raw HTML <${rawTag}> in mechane views. Fix: ${tagFix}`,
          });
        }
      }

      const isNarratingTextHost = rawTag === 'p' || (fromElements && NARRATING_COPY_TEXT_COMPONENTS.has(canonical));

      if (
        isNarratingTextHost &&
        !context.ancestors.some((ancestor) => NARRATING_COPY_TEXT_COMPONENTS.has(ancestor) || ancestor === 'EmptyState')
      ) {
        const bodyText = jsxStaticText(children);

        if (bodyText.length > 0) {
          checkNarratingCopy(bodyText, startOffset);
        }
      }

      if (isJsxFile) {
        const isElementHidden =
          getJsxAttr(opening, 'aria-hidden') !== undefined ||
          getJsxAttr(opening, 'hidden') !== undefined ||
          getJsxAttr(opening, 'data-mechane-sr-only') !== undefined;

        for (const attr of toNodeArray(opening.attributes)) {
          if (attr.type !== 'JSXAttribute') {
            continue;
          }

          const attrNameRecord = toNode(attr.name);
          const attrName = typeof attrNameRecord?.name === 'string' ? attrNameRecord.name : '';

          if (attrName === 'aria-label') {
            continue;
          }

          const attrStart = typeof attr.start === 'number' ? attr.start : startOffset;

          if (!isElementHidden && VISIBLE_LOADING_PROPS.has(attrName)) {
            const leadingAttrStr = leadingStaticTextOf(attr.value);

            if (leadingAttrStr !== null) {
              checkVisibleLoadingCopy(leadingAttrStr, attrStart);
            }
          }

          const attrStr = staticStringOf(attr.value);

          if (attrStr !== null && NARRATING_COPY_PROPS.has(attrName)) {
            checkNarratingCopy(attrStr, attrStart);
          }
        }

        if (!isElementHidden) {
          for (const child of children) {
            if (child.type === 'JSXText' && typeof child.value === 'string') {
              const childOffset = typeof child.start === 'number' ? child.start : startOffset;

              checkVisibleLoadingCopy(child.value, childOffset);
            } else if (child.type === 'JSXExpressionContainer') {
              const leadingChild = leadingStaticTextOf(child.expression);

              if (leadingChild !== null) {
                const childOffset = typeof child.start === 'number' ? child.start : startOffset;

                checkVisibleLoadingCopy(leadingChild, childOffset);
              }
            }
          }
        }
      }

      if (isJsxFile) {
        if (!isInternalFile && rawTag === 'style') {
          errors.push({
            file: rel,
            line: lineOf(source, startOffset),
            rule: 'mechane/no-style-injection',
            message: `Avoid inline <style> tags in JSX. Fix: Remove <style> and compose ${displayPackage} primitives.`,
          });
        }

        if (!isInternalFile) {
          for (const attr of toNodeArray(opening.attributes)) {
            if (attr.type === 'JSXSpreadAttribute') {
              const spreadOffset = typeof attr.start === 'number' ? attr.start : startOffset;

              checkSpreadPropsObject(attr.argument, spreadOffset, rawTag, canonical, fromElements, context.varInits);
              continue;
            }

            if (attr.type !== 'JSXAttribute') {
              continue;
            }

            const attrNameRecord = toNode(attr.name);
            const attrName = typeof attrNameRecord?.name === 'string' ? attrNameRecord.name : '';
            const propOffset = typeof attr.start === 'number' ? attr.start : startOffset;

            if (isAuthoringFile && COLOR_JSX_ATTR_NAMES.has(attrName)) {
              const colorVal = staticStringOf(attr.value);
              const hexMatch = colorVal === null ? null : HEX_COLOR_RE.exec(colorVal);

              if (hexMatch !== null && !reportedHexOffsets.has(propOffset)) {
                reportedHexOffsets.add(propOffset);
                errors.push({
                  file: rel,
                  line: lineOf(source, propOffset),
                  rule: 'mechane/no-raw-hex-color',
                  message: `Avoid raw hex color "${hexMatch[0].trim()}" on prop "${attrName}". Fix: Use semantic color tokens from ${displayPackage}/tokens.stylex instead.`,
                });
              }
            }

            checkConsumerPropEntry({
              attrName,
              valueNode: attr.value,
              propOffset,
              rawTag,
              canonical,
              fromElements,
              checkClassAndStyle: false,
            });
          }

          if (fromElements && canonical === 'RecordPage.View') {
            errors.push({
              file: rel,
              line: lineOf(source, startOffset),
              rule: 'mechane/closed-page-body',
              message:
                'RecordPage.View is promoted to <RecordPage>. Fix: Use <RecordPage title={...} read={...} body={{ kind: "single" | "tabs", ... }} /> directly.',
            });
          }

          if (fromElements && canonical === 'StagePipeline') {
            errors.push({
              file: rel,
              line: lineOf(source, startOffset),
              rule: 'mechane/closed-page-body',
              message:
                'StagePipeline was retired in 0.131.0. Fix: Use RecordPage status + facts + a collectionSurface of jobs/matches instead of a multi-stage wizard stepper.',
            });
          }
        }

        const classAttr = getJsxAttr(opening, 'className');
        const classText = classAttr === undefined ? null : staticStringOf(classAttr.value);

        if (classText !== null) {
          const adhocClasses = classText
            .trim()
            .split(/\s+/)
            .filter((token) => ADHOC_LAYOUT_CLASS_RE.test(token));

          if (adhocClasses.length > 0) {
            const classStart = typeof classAttr?.start === 'number' ? classAttr.start : startOffset;

            errors.push({
              file: rel,
              line: lineOf(source, classStart),
              rule: 'mechane/no-adhoc-layout-classname',
              message: `Avoid ad-hoc layout utility class(es) "${adhocClasses.join(' ')}" in className. Fix: Remove "${adhocClasses.join(' ')}" and compose ${displayPackage} surfaces directly.`,
            });
          } else if (!isInternalFile && classText.trim().length > 0) {
            const classStart = typeof classAttr?.start === 'number' ? classAttr.start : startOffset;

            errors.push({
              file: rel,
              line: lineOf(source, classStart),
              rule: 'mechane/no-style-override',
              message: `Avoid consumer className="${classText.trim()}" override in mechane views. Fix: Remove className and use ${displayPackage} components.`,
            });
          }
        } else if (!isInternalFile && classAttr !== undefined) {
          const classStart = typeof classAttr.start === 'number' ? classAttr.start : startOffset;

          errors.push({
            file: rel,
            line: lineOf(source, classStart),
            rule: 'mechane/no-style-override',
            message: `Avoid dynamic className overrides in mechane views. Fix: Remove className and compose ${displayPackage} primitives.`,
          });
        }

        const styleAttr = getJsxAttr(opening, 'style');

        if (styleAttr !== undefined) {
          const styleStart = typeof styleAttr.start === 'number' ? styleAttr.start : startOffset;

          errors.push({
            file: rel,
            line: lineOf(source, styleStart),
            rule: 'mechane/no-inline-style',
            message: `Avoid inline style={...} overrides in mechane views (including CSS custom property overrides). Fix: Remove style={...} and use ${displayPackage} surfaces and tokens.`,
          });
        }

        for (const [controlled, uncontrolled] of DUAL_CONTROLLED_PAIRS) {
          if (getJsxAttr(opening, controlled) !== undefined && getJsxAttr(opening, uncontrolled) !== undefined) {
            errors.push({
              file: rel,
              line: lineOf(source, startOffset),
              rule: 'mechane/no-dual-controlled-props',
              message: `<${rawTag}> passes both "${controlled}" and "${uncontrolled}". Fix: Keep either "${controlled}" (controlled) or "${uncontrolled}" (uncontrolled) on <${rawTag}>, not both.`,
            });
          }
        }
      }

      const ancestorEntry = fromElements ? canonical : rawTag === 'p' ? 'p' : '';
      const nextContext = {
        ...context,
        ancestors: [...context.ancestors, ancestorEntry],
        inHeaderSlot: context.inHeaderSlot || (fromElements && canonical === 'PageToolbar'),
        inElementsJsx: false,
        inElementsJsxProp: false,
      };

      walk(opening, {
        ...context,
        ancestors: [...context.ancestors, ancestorEntry],
        inElementsJsx: fromElements,
        inElementsJsxProp: false,
      });

      for (const child of children) {
        walk(child, nextContext);
      }

      return;
    }

    for (const [key, value] of Object.entries(record)) {
      if (!SKIPPED_AST_KEYS.has(key)) {
        walk(value, context);
      }
    }
  }

  const rootScope = createBlockScope();
  const rootBindings = collectScopeBindings(toNodeArray(parsed.program.body), new Set(), new Map(), new Map());

  walk(parsed.program, {
    ancestors: [],
    inActionProp: false,
    inHeaderSlot: false,
    inElementsJsx: false,
    inElementsJsxProp: false,
    blockScope: rootScope,
    shadowedLocals: rootBindings.shadowedLocals,
    symbolAliases: rootBindings.symbolAliases,
    varInits: rootBindings.varInits,
  });
  flushBlockScope(rootScope);

  return { errors, unsafeRefs };
}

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
            ? `Import or re-export from ${displayPackage}/unsafe detected. Fix: Replace ${displayPackage}/unsafe imports with WorkspacePage, CollectionPage, RecordPage.View, or WorkbenchPage, or pass --max-unsafe=<N> during migration.`
            : `Unsafe import count (${unsafeRefs.length}) exceeds --max-unsafe=${maxUnsafe}. Fix: Migrate ${displayPackage}/unsafe usages to primary archetypes (WorkspacePage, CollectionPage, RecordPage.View, WorkbenchPage).`,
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
