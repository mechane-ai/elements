export const EXTENSIONS = new Set(['.tsx', '.jsx', '.ts', '.mts', '.js', '.mjs', '.cjs']);
export const STYLESHEET_EXTENSIONS = new Set(['.css', '.scss', '.sass', '.less', '.styl']);
export const HTML_EXTENSIONS = new Set(['.html', '.htm']);
export const JSX_EXTENSIONS = new Set(['.tsx', '.jsx']);
export const IGNORED_DIRS = new Set(['node_modules', 'dist', 'build', '.git', '.wrangler', 'storybook-static']);
export const APPROVED_STYLESHEET_IMPORT_RE = /^@(?:mechane-ai|softmax-universe)\/[a-z0-9-]+\/styles\.css$/i;
export const STYLESHEET_SPECIFIER_RE = /\.(?:css|scss|sass|less|styl)(?:\?.*)?$/i;
export const CONSUMER_STYLE_AUTHORING_PACKAGES = new Set([
  '@stylexjs/stylex',
  'styled-components',
  '@emotion/react',
  '@emotion/styled',
  '@linaria/core',
  '@vanilla-extract/css',
  'tailwindcss',
]);
export const COMPOUND_AMPERSAND_LABEL_RE = /\S+\s+&\s+\S+/;
export const CLOSED_PAGE_COMPONENTS = new Set([
  'WorkspacePage',
  'RecordPage',
  'CollectionPage',
  'WorkbenchPage',
  'FocusPage',
]);
export const REMOVED_PAGE_PROPS = new Set([
  'content',
  'items',
  'bleed',
  'metrics',
  'hero',
  'placeholder',
  'description',
  'aside',
  'banner',
  'header',
]);
export const LEGACY_APP_SHELL_PROPS = new Set([
  'rail',
  'sidebar',
  'sidebarHeader',
  'sidebarFooter',
  'railFooter',
  'footer',
]);
export const SECTIONS_MAX = 2;
export const SEGMENTED_ITEMS_MIN = 2;
export const SEGMENTED_ITEMS_MAX = 4;
export const UNSAFE_REASON_CHARS_MIN = 10;
export const REFRESH_WORDS_MAX = 3;
export const REFRESH_MODIFIER_WORDS_MIN = 2;
export const DECIMAL_RADIX = 10;
export const MAX_TABLE_COLUMNS = 7;
export const MAX_METRIC_GRID_ITEMS = 5;
export const MAX_TAB_LABEL_CHARS = 36;
export const MAX_NAV_LABEL_CHARS = 28;
export const MAX_COLUMN_LABEL_CHARS = 28;
export const MAX_METRIC_DETAIL_CHARS = 48;
export const MAX_EMPTY_STATE_BODY_CHARS = 160;
export const MIN_COLUMN_ARRAY_MATCHES = 2;

export const DEFAULT_ELEMENTS_PACKAGE = '@mechane-ai/elements';
export const STYLEX_PACKAGE = '@stylexjs/stylex';
export const STYLEX_COLOR_CALL_NAMES = new Set(['create', 'createTheme', 'defineVars']);
export const HEX_COLOR_RE = /(?:^|[\s,(])#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})(?=$|[\s,);])/i;
export const COLOR_JSX_ATTR_NAMES = new Set([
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
export const DESCRIPTOR_ARRAY_KEYS = new Set(['tabs', 'items', 'columns', 'filters', 'actions']);
export const SYNC_LOCAL_ACTION_PROPS = new Set(['onSelect', 'onNavigate']);
export const VISIBLE_LOADING_COPY_RE = /^(?:loading|checking|fetching|initializing)\b/i;
export const RAW_JSON_TAB_RE = /^(?:raw\s+)?json$/i;
export const HEX_HASH_OR_UUID_RE =
  /\b(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|(?=[0-9a-f]*\d)[0-9a-f]{7,})\b/i;
export const METRIC_TEMPLATE_PATTERNS = [
  /^0\s+\/\s+0(?:\s*\([^)]*\))?$/,
  /^[+-]?0\s*%(?:\s*\(±\s*0\s*%?\))?$/,
  /^[+-]?0\s*±\s*0\s*%?$/,
  /^\$0(?:\s*\/\s*[a-z]+)?$/i,
  /^[+-]?0\s*(?:ms|µs|us|ns|s|min|hr|hrs|h|bps|kbps|mbps|gbps|kb|mb|gb|tb|tok\/s|req\/s|ops\/s|\/s|x)$/i,
];
export const NARRATING_UI_COPY_RE =
  /\b(?:(?:click|select|tap|hover(?:\s+over)?)\s+(?:any|a)\s+(?:row|cell|bar|point|item|card|column|tab|node|entry)|auto-(?:revalidating|updating|refreshing|polling|syncing)|updates?\s+automatically\s+every|use\s+the\s+(?:filters?|search|controls?|buttons?|dropdown|tabs?)\s+(?:above|below|to))\b/i;
export const VISIBLE_LOADING_PROPS = new Set([
  'title',
  'identityStatus',
  'heading',
  'description',
  'detail',
  'caption',
  'empty',
  'filteredEmpty',
  'subtitle',
  'eyebrow',
]);
export const NARRATING_COPY_PROPS = new Set(['caption', 'detail', 'description']);
export const NARRATING_COPY_TEXT_COMPONENTS = new Set(['Muted', 'Text', 'p']);
export const HEADER_BADGE_COMPONENTS = new Set(['Badge', 'Status']);
export const PAGE_HEADER_HOST_COMPONENTS = new Set([
  'WorkspacePage',
  'CollectionPage',
  'RecordPage',
  'WorkbenchPage',
  'FocusPage',
  'PageToolbar',
  'PageLayout',
  'UnsafePageLayout',
]);
export const PAGE_HEADER_SLOTS = new Set(['status', 'meta', 'title', 'action', 'actions', 'leading', 'scopeControl']);
export const TABLE_HOST_COMPONENTS = new Set(['DataTable', 'CollectionPage', 'CollectionSection', 'UnsafeDataTable']);
export const NAV_TEXT_COMPONENTS = new Set(['NavigationLink', 'NavigationItem']);
export const COLUMN_OBJECT_IDENTIFYING_KEYS = new Set(['cell', 'role', 'value']);

export const FORBIDDEN_REFRESH_WORDS = new Set(['refresh', 'reload', 'refetch']);
export const REFRESH_MODIFIER_WORDS = new Set(['force', 'manual', 'hard', 'full']);
export const REFRESH_ICON_NAMES = new Set(['RefreshCw', 'RefreshCcw', 'RotateCw', 'RotateCcw']);
export const ACTION_BUTTON_NAMES = new Set([
  'Button',
  'IconButton',
  'TextButton',
  'ToolbarAction',
  'UnsafeToolbarAction',
  'ConfirmButton',
  'MutationButton',
]);
export const ACTION_OBJECT_KEYS = new Set(['onAction', 'onClick', 'onSelect', 'onConfirm', 'kind']);
export const ACTION_PROP_NAMES = new Set(['action', 'actions', 'selectionActions', 'items']);
export const ACTION_LABEL_KEYS = new Set(['label', 'aria-label', 'title']);
export const UNSAFE_COMPOUND_ROOT_PARTS = new Set(['Root', 'Layout', 'Group']);
export const STATIC_REASON_PROP_NAMES = new Set(['query', 'rowAction']);
export const BLOCK_COMPONENT_NAMES = new Set([
  'PageSection',
  'UnsafePageSection',
  'CollectionSection',
  'ChartGrid',
  'MetricGrid',
  'SettingsSection',
  'DataTable',
  'Details',
]);
export const DATA_SURFACE_NAMES = new Set([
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
export const PAGE_ARCHETYPE_NAMES = new Set([
  'WorkspacePage',
  'CollectionPage',
  'RecordPage',
  'WorkbenchPage',
  'FocusPage',
  'RecordPage.View',
]);
export const TRIVIAL_UNSAFE_REASONS = new Set(['todo', 'temp', 'legacy', 'custom', 'needed', 'wip', 'fixme', 'hack']);
export const DUAL_CONTROLLED_PAIRS = [
  ['value', 'defaultValue'],
  ['open', 'defaultOpen'],
  ['checked', 'defaultChecked'],
  ['selectedId', 'defaultSelectedId'],
  ['activeTab', 'defaultActiveTab'],
  ['pressed', 'defaultPressed'],
  ['expanded', 'defaultExpanded'],
];
export const PROSE_FIELD_NAMES = new Set(['notes', 'description', 'summary', 'message', 'details', 'reason', 'error']);
export const COLUMN_OBJECT_KEYS = new Set(['id', 'label', 'cell', 'value']);
export const RAW_HTML_CONTROL_TAGS = new Set(['button', 'table', 'select', 'input', 'textarea', 'dialog']);

export const TANSTACK_CACHE_PACKAGES = ['@tanstack/db', '@tanstack/query-core', '@tanstack/react-query'];
export const FETCH_CALLEE_NAMES = new Set(['fetch', 'authFetch']);
export const GLOBAL_FETCH_OBJECTS = new Set(['', 'globalThis', 'window', 'self']);
export const UI_PAGE_OR_COMPONENT_DIR_RE = /(?:^|\/)(?:pages|components)\//;
export const DATA_LAYER_DIR_RE = /(?:^|\/)(?:data|store|stores|client|api|sdk|services|lib|utils)\//;
export const FUNCTION_NODE_TYPES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
export const SKIPPED_AST_KEYS = new Set(['loc', 'start', 'end']);
export const ADHOC_LAYOUT_CLASS_RE = /^(?:[a-z0-9-]+:)*(?:max-w|px|py|p|mx|my|grid-cols|gap|space-y)-.+/;
export const TEST_OR_STORY_RE = /(?:^|\/)(?:__tests__|stories)\/|\.(?:test|spec|stories)\.[cm]?[jt]sx?$/;

export const USAGE = [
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
 * Returns the fix suggestion for a forbidden raw HTML control tag using the configured display package name.
 *
 * @param {string} rawTag Raw HTML tag name.
 * @param {string} displayPackage Package name to recommend in fix messages.
 * @returns {string} Actionable fix suggestion.
 */
export function rawHtmlControlFix(rawTag, displayPackage) {
  switch (rawTag) {
    case 'button':
      return `Replace <button> with <Button>, <IconButton>, or <MutationButton> from ${displayPackage}.`;
    case 'table':
      return `Replace <table> with collectionSurface, <CollectionSection>, or <DataTable> from ${displayPackage}/collections.`;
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
