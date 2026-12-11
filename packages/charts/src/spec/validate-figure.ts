import type { JsonKind, RequiredProps } from './figure-registry.tsx';
import type { FigureChart, FigureChartProps, FigureFamily, FigureSpec, JsonProps } from './figure-spec.ts';

/** The outcome of checking a figure spec: the spec, typed, or the first reason it cannot be drawn. */
export type FigureSpecResult =
  | { readonly kind: 'ok'; readonly spec: FigureSpec }
  | { readonly kind: 'invalid'; readonly message: string };

/** Data-only validation metadata for one registered chart (zero React or UI imports). */
export type FigureValidationEntry<Chart extends FigureChart = FigureChart> = {
  readonly chart: Chart;
  readonly family: FigureFamily;
  readonly required: RequiredProps<JsonProps<FigureChartProps[Chart]>>;
};

export type FigureValidationRegistry = { readonly [Chart in FigureChart]: FigureValidationEntry<Chart> };

const figureBase = { locale: 'string', title: 'string' } as const;

/**
 * Pure data-only validation metadata for every registered figure chart.
 * Kept separate from `figure-registry.tsx` so `validateFigureSpec` remains synchronous and zero-dependency in both
 * browser and server runtimes while TypeScript verifies parity with `FigureChartProps`.
 */
export const figureValidationMetadata: FigureValidationRegistry = {
  BarChart: {
    chart: 'BarChart',
    family: 'cartesian',
    required: { ...figureBase, categories: 'array', series: 'array', valueFormat: 'object' },
  },
  BridgeChart: {
    chart: 'BridgeChart',
    family: 'cartesian',
    required: { ...figureBase, steps: 'array', valueFormat: 'object' },
  },
  BreakdownBar: {
    chart: 'BreakdownBar',
    family: 'cartesian',
    required: { ...figureBase, items: 'array', total: 'number', valueFormat: 'object' },
  },
  ScatterPlot: {
    chart: 'ScatterPlot',
    family: 'cartesian',
    required: { ...figureBase, points: 'array', x: 'object', y: 'object' },
  },
  LineChart: {
    chart: 'LineChart',
    family: 'cartesian',
    required: { ...figureBase, series: 'array', timestampUnit: 'string', timeFormat: 'object', valueFormat: 'object' },
  },
  AreaChart: {
    chart: 'AreaChart',
    family: 'cartesian',
    required: { ...figureBase, series: 'array', timestampUnit: 'string', timeFormat: 'object', valueFormat: 'object' },
  },
  SmallMultiples: {
    chart: 'SmallMultiples',
    family: 'cartesian',
    required: { locale: 'string', charts: 'array', timestampUnit: 'string', timeFormat: 'object' },
  },
  Sparkline: {
    chart: 'Sparkline',
    family: 'cartesian',
    required: {
      title: 'string',
      summary: 'string',
      unit: 'string',
      timestampUnit: 'string',
      series: 'object',
      valueDomain: 'array',
    },
  },
  Histogram: {
    chart: 'Histogram',
    family: 'distribution',
    required: { ...figureBase, bins: 'array', value: 'object', count: 'object' },
  },
  ECDF: {
    chart: 'ECDF',
    family: 'distribution',
    required: { ...figureBase, points: 'array', value: 'object', probability: 'object' },
  },
  IntervalPlot: {
    chart: 'IntervalPlot',
    family: 'distribution',
    required: { ...figureBase, items: 'array', value: 'object', intervalLabel: 'string' },
  },
  RankedBars: {
    chart: 'RankedBars',
    family: 'distribution',
    required: { ...figureBase, items: 'array', value: 'object' },
  },
  BoxPlot: {
    chart: 'BoxPlot',
    family: 'distribution',
    required: { ...figureBase, groups: 'array', value: 'object', whiskerLabel: 'string' },
  },
  ViolinPlot: {
    chart: 'ViolinPlot',
    family: 'distribution',
    required: { ...figureBase, groups: 'array', value: 'object', densityLabel: 'string' },
  },
  StripPlot: {
    chart: 'StripPlot',
    family: 'distribution',
    required: { ...figureBase, groups: 'array', points: 'array', value: 'object' },
  },
  Ridgeline: {
    chart: 'Ridgeline',
    family: 'distribution',
    required: { ...figureBase, rows: 'array', value: 'object', densityLabel: 'string' },
  },
  Matrix: {
    chart: 'Matrix',
    family: 'matrix',
    required: {
      ...figureBase,
      rows: 'array',
      columns: 'array',
      cells: 'array',
      valueLabel: 'string',
      valueFormat: 'object',
      domain: 'array',
      palette: 'string',
    },
  },
  TokenHeatmap: {
    chart: 'TokenHeatmap',
    family: 'matrix',
    required: {
      ...figureBase,
      tokens: 'array',
      valueLabel: 'string',
      valueFormat: 'object',
      domain: 'array',
      palette: 'string',
    },
  },
  ConfusionMatrix: {
    chart: 'ConfusionMatrix',
    family: 'matrix',
    required: { ...figureBase, classes: 'array', counts: 'array' },
  },
  CorrelationMatrix: {
    chart: 'CorrelationMatrix',
    family: 'matrix',
    required: { ...figureBase, variables: 'array', coefficients: 'array' },
  },
  AttentionMatrix: {
    chart: 'AttentionMatrix',
    family: 'matrix',
    required: { ...figureBase, sources: 'array', destinations: 'array', weights: 'array' },
  },
  CalendarHeatmap: {
    chart: 'CalendarHeatmap',
    family: 'matrix',
    required: {
      ...figureBase,
      days: 'array',
      range: 'object',
      weekStartsOn: 'string',
      valueLabel: 'string',
      valueFormat: 'object',
    },
  },
  RelationGraph: {
    chart: 'RelationGraph',
    family: 'graph',
    required: { ...figureBase, nodes: 'array', edges: 'array', width: 'number', height: 'number' },
  },
  FlowDiagram: {
    chart: 'FlowDiagram',
    family: 'graph',
    required: { ...figureBase, nodes: 'array', links: 'array', valueFormat: 'object' },
  },
  AttributionGraph: {
    chart: 'AttributionGraph',
    family: 'graph',
    required: {
      ...figureBase,
      layers: 'array',
      nodes: 'array',
      edges: 'array',
      weightLabel: 'string',
      weightFormat: 'object',
    },
  },
  TreeDiagram: { chart: 'TreeDiagram', family: 'graph', required: { ...figureBase, nodes: 'array' } },
  Treemap: {
    chart: 'Treemap',
    family: 'hierarchy',
    required: { ...figureBase, items: 'array', valueFormat: 'object' },
  },
  Icicle: { chart: 'Icicle', family: 'hierarchy', required: { ...figureBase, nodes: 'array', valueFormat: 'object' } },
  Waterfall: {
    chart: 'Waterfall',
    family: 'timeline',
    required: {
      ...figureBase,
      items: 'array',
      start: 'number',
      end: 'number',
      rowLabel: 'string',
      summaryLabel: 'string',
      offsetFormat: 'object',
    },
  },
  EventStrip: {
    chart: 'EventStrip',
    family: 'timeline',
    required: { ...figureBase, lanes: 'array', events: 'array', timeFormat: 'object' },
  },
  CurveChart: {
    chart: 'CurveChart',
    family: 'trend',
    required: { ...figureBase, series: 'array', x: 'object', y: 'object' },
  },
  RunsChart: {
    chart: 'RunsChart',
    family: 'trend',
    required: { ...figureBase, runs: 'array', x: 'object', y: 'object', featured: 'array' },
  },
  SlopeChart: {
    chart: 'SlopeChart',
    family: 'trend',
    required: { ...figureBase, conditions: 'array', items: 'array', value: 'object' },
  },
  BumpChart: { chart: 'BumpChart', family: 'trend', required: { ...figureBase, stages: 'array', items: 'array' } },
  HorizonChart: {
    chart: 'HorizonChart',
    family: 'trend',
    required: { ...figureBase, series: 'array', x: 'object', value: 'object', bands: 'number' },
  },
  DotPlot: {
    chart: 'DotPlot',
    family: 'comparison',
    required: { ...figureBase, rows: 'array', series: 'array', value: 'object' },
  },
  DumbbellPlot: {
    chart: 'DumbbellPlot',
    family: 'comparison',
    required: { ...figureBase, rows: 'array', fromLabel: 'string', toLabel: 'string', value: 'object' },
  },
  BulletBar: { chart: 'BulletBar', family: 'comparison', required: { ...figureBase, rows: 'array', value: 'object' } },
  ContourPlot: {
    chart: 'ContourPlot',
    family: 'relationship',
    required: { ...figureBase, grid: 'object', levels: 'array', x: 'object', y: 'object', value: 'object' },
  },
  ScatterMatrix: {
    chart: 'ScatterMatrix',
    family: 'relationship',
    required: { ...figureBase, dimensions: 'array', rows: 'array' },
  },
  ParallelCoordinates: {
    chart: 'ParallelCoordinates',
    family: 'relationship',
    required: { ...figureBase, dimensions: 'array', rows: 'array' },
  },
  EmbeddingMap: {
    chart: 'EmbeddingMap',
    family: 'relationship',
    required: { ...figureBase, points: 'object', groups: 'array', x: 'object', y: 'object' },
  },
  DensityMap: {
    chart: 'DensityMap',
    family: 'relationship',
    required: { ...figureBase, histogram: 'object', x: 'object', y: 'object', count: 'object' },
  },
  TokenExamples: {
    chart: 'TokenExamples',
    family: 'text',
    required: {
      ...figureBase,
      examples: 'array',
      valueLabel: 'string',
      valueFormat: 'object',
      domain: 'array',
      palette: 'string',
    },
  },
  TokenPredictions: { chart: 'TokenPredictions', family: 'text', required: { ...figureBase, predictions: 'array' } },
  TokenGrid: {
    chart: 'TokenGrid',
    family: 'text',
    required: {
      ...figureBase,
      columns: 'array',
      rows: 'array',
      cells: 'array',
      valueLabel: 'string',
      valueFormat: 'object',
      domain: 'array',
      palette: 'string',
    },
  },
  TokenLinks: {
    chart: 'TokenLinks',
    family: 'text',
    required: {
      ...figureBase,
      tokens: 'array',
      links: 'array',
      weightLabel: 'string',
      valueFormat: 'object',
      domain: 'array',
      direction: 'string',
    },
  },
  ImageGrid: { chart: 'ImageGrid', family: 'image', required: { ...figureBase, items: 'array' } },
  AttributionOverlay: {
    chart: 'AttributionOverlay',
    family: 'image',
    required: {
      ...figureBase,
      image: 'object',
      grid: 'object',
      valueLabel: 'string',
      valueFormat: 'object',
      domain: 'array',
      palette: 'string',
    },
  },
  ImageAtlas: {
    chart: 'ImageAtlas',
    family: 'image',
    required: { ...figureBase, columns: 'number', rows: 'number', cells: 'array' },
  },
};

type ValueKind = JsonKind | 'null' | 'undefined' | 'function' | 'other';

const NOT_A_SPEC = 'A figure spec is an object with `chart` and `props`.';
const suggestion = { count: 3, pair: 2, likenessMin: 0.5 } as const;
const vowelKinds: ReadonlySet<ValueKind> = new Set(['array', 'object', 'undefined', 'other']);
const TOP_LEVEL_KEYS: ReadonlySet<string> = new Set(['chart', 'props']);
const RESERVED_OBJECT_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);
const FORBIDDEN_SLOTS: ReadonlySet<string> = new Set([
  'actions',
  'children',
  'figure',
  'footer',
  'scaleLegend',
  'seriesLegend',
]);
const FORBIDDEN_REACT_PROPS: ReadonlySet<string> = new Set(['ref', 'key', 'dangerouslySetInnerHTML']);
const CALLBACK_PROP_RE = /^on[A-Z]/;
const VALID_FIGURE_STATUSES: ReadonlySet<string> = new Set(['ready', 'loading', 'refreshing']);
const COVERAGE_KEYS: ReadonlySet<string> = new Set(['shown', 'total', 'unit']);
const REPORT_KEYS: ReadonlySet<string> = new Set(['meta', 'summary', 'seriesValues']);

function isPlainObject(value: unknown): value is Readonly<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const prototype: unknown = Object.getPrototypeOf(value);

  if (prototype !== Object.prototype && prototype !== null) {
    return false;
  }

  if (Object.getOwnPropertySymbols(value).length > 0 || Object.hasOwn(value, '$$typeof')) {
    return false;
  }

  return true;
}

function kindOf(value: unknown): ValueKind {
  if (value === null) {
    return 'null';
  }

  if (Array.isArray(value)) {
    return 'array';
  }

  switch (typeof value) {
    case 'string':
      return 'string';
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'object':
      return 'object';
    case 'undefined':
      return 'undefined';
    case 'function':
      return 'function';
    case 'bigint':
    case 'symbol':
      return 'other';
  }

  return 'other';
}

function article(kind: ValueKind): string {
  return `${vowelKinds.has(kind) ? 'an' : 'a'} ${kind}`;
}

function registeredEntry(name: string): FigureValidationEntry | undefined {
  if (!Object.hasOwn(figureValidationMetadata, name)) {
    return undefined;
  }

  return figureValidationMetadata[name as FigureChart];
}

/** The pairs of adjacent letters in a name, the unit two names are compared by. */
function letterPairs(name: string): ReadonlyArray<string> {
  return Array.from({ length: Math.max(name.length - 1, 0) }, (_, index) => name.slice(index, index + suggestion.pair));
}

/** How alike two names are, from 0 to 1: twice the shared letter pairs over all pairs. */
function likeness(left: string, right: string): number {
  const leftPairs = letterPairs(left);
  const rightPairs = new Set(letterPairs(right));
  const shared = leftPairs.filter((pair) => rightPairs.has(pair)).length;
  const total = leftPairs.length + rightPairs.size;

  return total === 0 ? 0 : (suggestion.pair * shared) / total;
}

/** Registered chart names close to a name that is not registered, closest first. */
function closeNames(name: string): ReadonlyArray<string> {
  const wanted = name.toLowerCase();

  return Object.values(figureValidationMetadata)
    .map(({ chart }) => {
      const known = chart.toLowerCase();
      const isPart = wanted.length > 0 && (known.includes(wanted) || wanted.includes(known));

      return { chart, score: isPart ? 1 : likeness(wanted, known) };
    })
    .filter(({ score }) => score >= suggestion.likenessMin)
    .toSorted((left, right) => right.score - left.score)
    .slice(0, suggestion.count)
    .map(({ chart }) => chart);
}

/**
 * Recursively verifies that `value` is strictly plain JSON: no functions, no `NaN`/`Infinity`, no circular references,
 * no `bigint`/`symbol`, no non-plain objects (`Date`, `Map`, `Set`, React elements), and no sparse or `undefined` array
 * elements.
 */
function jsonValueProblem(value: unknown, ancestors: Set<object>, inArray: boolean): string | undefined {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return undefined;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return 'A figure spec is plain JSON and cannot contain non-finite numbers (NaN or Infinity).';
    }

    return undefined;
  }

  if (typeof value === 'function') {
    return 'A figure spec is plain JSON, and its props hold a function. Pass callbacks to Figure beside the spec.';
  }

  if (typeof value === 'undefined') {
    return inArray ? 'A figure spec is plain JSON and cannot contain undefined array entries.' : undefined;
  }

  if (typeof value === 'bigint' || typeof value === 'symbol') {
    return `A figure spec is plain JSON and cannot contain ${typeof value} values.`;
  }

  if (typeof value !== 'object') {
    return 'A figure spec is plain JSON and cannot contain non-JSON values.';
  }

  if (ancestors.has(value)) {
    return 'A figure spec is plain JSON and cannot contain circular references.';
  }

  if (Array.isArray(value)) {
    ancestors.add(value);

    for (let index = 0; index < value.length; index += 1) {
      if (!(index in value)) {
        ancestors.delete(value);

        return 'A figure spec is plain JSON and cannot contain sparse arrays.';
      }

      const problem = jsonValueProblem(value[index], ancestors, true);

      if (problem !== undefined) {
        ancestors.delete(value);

        return problem;
      }
    }

    ancestors.delete(value);

    return undefined;
  }

  if (!isPlainObject(value)) {
    return 'A figure spec is plain JSON and cannot contain non-plain objects.';
  }

  ancestors.add(value);

  for (const [key, nestedValue] of Object.entries(value)) {
    if (RESERVED_OBJECT_KEYS.has(key)) {
      ancestors.delete(value);

      return `A figure spec cannot include reserved key \`${key}\`.`;
    }

    const problem = jsonValueProblem(nestedValue, ancestors, false);

    if (problem !== undefined) {
      ancestors.delete(value);

      return problem;
    }
  }

  ancestors.delete(value);

  return undefined;
}

function ownedFieldsProblem(chart: string, values: ReadonlyMap<string, unknown>): string | undefined {
  if (values.has('locale')) {
    const locale = values.get('locale');

    if (typeof locale !== 'string' || locale.trim().length === 0) {
      return `${chart} needs \`locale\` as a non-empty string, such as "en-US".`;
    }
  }

  if (values.has('title')) {
    const title = values.get('title');

    if (typeof title !== 'string' || title.trim().length === 0) {
      return `${chart} needs \`title\` as a non-empty string.`;
    }
  }

  for (const textKey of ['description', 'source', 'emptyLabel'] as const) {
    if (values.has(textKey)) {
      const textValue = values.get(textKey);

      if (textValue !== undefined && typeof textValue !== 'string') {
        return `${chart} needs \`${textKey}\` as a string, not ${article(kindOf(textValue))}.`;
      }
    }
  }

  if (values.has('status')) {
    const status = values.get('status');

    if (status !== undefined && (typeof status !== 'string' || !VALID_FIGURE_STATUSES.has(status))) {
      return `${chart} \`status\` must be "ready", "loading", or "refreshing".`;
    }
  }

  if (values.has('transforms')) {
    const transforms = values.get('transforms');

    if (
      transforms !== undefined &&
      (!Array.isArray(transforms) || transforms.some((entry) => typeof entry !== 'string'))
    ) {
      return `${chart} needs \`transforms\` as an array of strings.`;
    }
  }

  if (values.has('coverage')) {
    const coverage = values.get('coverage');

    if (coverage !== undefined) {
      if (!isPlainObject(coverage)) {
        return `${chart} needs \`coverage\` as an object with \`shown\`, \`total\`, and \`unit\`.`;
      }

      for (const key of Object.keys(coverage)) {
        if (!COVERAGE_KEYS.has(key)) {
          return `${chart} \`coverage\` does not accept unknown field \`${key}\`.`;
        }
      }

      const shown = coverage['shown'];
      const total = coverage['total'];
      const unit = coverage['unit'];

      if (typeof shown !== 'number' || !Number.isFinite(shown) || shown < 0) {
        return `${chart} \`coverage.shown\` must be a non-negative finite number.`;
      }

      if (typeof total !== 'number' || !Number.isFinite(total) || total < 0) {
        return `${chart} \`coverage.total\` must be a non-negative finite number.`;
      }

      if (typeof unit !== 'string' || unit.trim().length === 0) {
        return `${chart} \`coverage.unit\` must be a non-empty string.`;
      }
    }
  }

  if (values.has('report')) {
    const report = values.get('report');

    if (report !== undefined) {
      if (!isPlainObject(report)) {
        return `${chart} needs \`report\` as a plain object.`;
      }

      for (const key of Object.keys(report)) {
        if (key === 'actions') {
          return `${chart} \`report\` cannot include React slot \`actions\`.`;
        }

        if (!REPORT_KEYS.has(key)) {
          return `${chart} \`report\` does not accept unknown field \`${key}\`.`;
        }
      }

      if (report['summary'] !== undefined && report['seriesValues'] !== undefined) {
        return `${chart} \`report\` cannot set both \`summary\` and \`seriesValues\`.`;
      }

      if (report['meta'] !== undefined && typeof report['meta'] !== 'string') {
        return `${chart} \`report.meta\` must be a string in a JSON figure spec.`;
      }

      if (report['summary'] !== undefined && typeof report['summary'] !== 'string') {
        return `${chart} \`report.summary\` must be a string in a JSON figure spec.`;
      }

      if (report['seriesValues'] !== undefined) {
        const seriesValues = report['seriesValues'];

        if (!isPlainObject(seriesValues)) {
          return `${chart} \`report.seriesValues\` must be a plain object mapping series IDs to strings.`;
        }

        for (const [seriesKey, value] of Object.entries(seriesValues)) {
          if (value !== undefined && typeof value !== 'string') {
            return `${chart} \`report.seriesValues.${seriesKey}\` must be a string.`;
          }
        }
      }
    }
  }

  return undefined;
}

function propsProblem(chart: string, required: Readonly<Record<string, JsonKind>>, props: unknown): string | undefined {
  if (typeof props !== 'object' || props === null || Array.isArray(props)) {
    return `${chart} needs \`props\` as an object, not ${article(kindOf(props))}.`;
  }

  if (!isPlainObject(props)) {
    return 'A figure spec is plain JSON, and `props` must be a plain object.';
  }

  for (const key of Object.keys(props)) {
    if (key === 'read') {
      return 'A figure spec cannot include `read`; pass static JSON data inside `props`.';
    }

    if (key === 'hideTitle') {
      return 'A figure spec cannot include `hideTitle`; chart titles are owned by the figure or its host.';
    }

    if (FORBIDDEN_SLOTS.has(key)) {
      return `A figure spec cannot include React slot \`${key}\`.`;
    }

    if (FORBIDDEN_REACT_PROPS.has(key)) {
      return `A figure spec cannot include React prop \`${key}\`.`;
    }

    if (RESERVED_OBJECT_KEYS.has(key)) {
      return `A figure spec cannot include reserved key \`${key}\`.`;
    }

    if (CALLBACK_PROP_RE.test(key)) {
      return `A figure spec is plain JSON and cannot include callback prop \`${key}\`. Pass callbacks to Figure beside the spec.`;
    }
  }

  const jsonProblem = jsonValueProblem(props, new Set<object>(), false);

  if (jsonProblem !== undefined) {
    return jsonProblem;
  }

  const values = new Map<string, unknown>(Object.entries(props));

  for (const [key, kind] of Object.entries(required)) {
    const actual = kindOf(values.get(key));

    if (actual === 'undefined') {
      return `${chart} needs the prop \`${key}\` (${article(kind)}).`;
    }

    if (actual !== kind) {
      return `${chart} needs \`${key}\` as ${article(kind)}, not ${article(actual)}.`;
    }
  }

  return ownedFieldsProblem(chart, values);
}

/** The first reason an input is not a figure spec `Figure` can hand to its chart, or undefined when it is one. */
function figureSpecProblem(input: unknown): string | undefined {
  if (!isPlainObject(input)) {
    return NOT_A_SPEC;
  }

  for (const key of Object.keys(input)) {
    if (!TOP_LEVEL_KEYS.has(key)) {
      return `A figure spec only accepts \`chart\` and \`props\`, not \`${key}\`.`;
    }
  }

  const chart = input['chart'];

  if (typeof chart !== 'string') {
    return 'A figure spec needs `chart`, the name of a registered chart, as a string.';
  }

  const entry = registeredEntry(chart);

  if (entry === undefined) {
    const close = closeNames(chart);
    const hint = close.length > 0 ? ` Did you mean ${close.join(', ')}?` : '';

    return `"${chart}" is not a registered chart.${hint}`;
  }

  return propsProblem(chart, entry.required, input['props']);
}

/**
 * Whether an input is a figure spec, given what `figureSpecProblem` said of it. The check is structural, so the spec's
 * deeper values stay each chart's to check.
 */
// TypeScript cannot carry a structural check made at run time onto the union of every chart's props.
// ast-grep-ignore: type-predicate
function isFigureSpec(input: unknown, problem: string | undefined): input is FigureSpec {
  return problem === undefined && typeof input === 'object' && input !== null;
}

/**
 * Checks a figure spec from an agent, a server or a file before it is drawn. The check is synchronous, zero-dep, and
 * structural: a plain object with only `chart` and `props`, a registered `chart`, strictly JSON values (no functions,
 * non-finite numbers, circular references, or non-plain objects), no forbidden `read`/`hideTitle`/slot props, every
 * required prop of the right JSON kind, and valid owned framing fields.
 */
export function validateFigureSpec(input: unknown): FigureSpecResult {
  const message = figureSpecProblem(input);

  return isFigureSpec(input, message)
    ? { kind: 'ok', spec: input }
    : { kind: 'invalid', message: message ?? NOT_A_SPEC };
}
