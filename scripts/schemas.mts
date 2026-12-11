import { Schema } from 'effect';

const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const RELEASE_TAG_RE = /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

/** Typed schema validation failure for build, packaging, and ingestion scripts. */
export class ArtifactSchemaError extends Schema.TaggedError<ArtifactSchemaError>()('ArtifactSchemaError', {
  artifact: Schema.NonEmptyString,
  detail: Schema.String,
}) {}

/** Compiled StyleX CSS payload emitted per atomic rule. */
export const StylexCompiledStyleSchema = Schema.Struct({
  ltr: Schema.String,
  rtl: Schema.optional(Schema.Union([Schema.String, Schema.Null])),
});

/** Single StyleX rule tuple `[className, compiledStyle, priority]` accepted by `processStylexRules`. */
export const StylexRuleSchema = Schema.Tuple([Schema.String, StylexCompiledStyleSchema, Schema.Number]);

/** Pre-compiled StyleX rules artifact exported at `@mechane-ai/elements/extend/stylex-rules.json`. */
export const StylexRulesArtifactSchema = Schema.Struct({
  formatVersion: Schema.Literal(1),
  elementsVersion: Schema.NonEmptyString,
  stylexVersion: Schema.NonEmptyString,
  classNamePrefix: Schema.NonEmptyString,
  useCSSLayers: Schema.Boolean,
  rules: Schema.Array(StylexRuleSchema),
});

export type StylexRulesArtifact = typeof StylexRulesArtifactSchema.Type;
export const decodeStylexRulesArtifact = Schema.decodeUnknownSync(StylexRulesArtifactSchema);

/** Safety classification of a catalog export or recipe. */
export const SafetyTierSchema = Schema.Literals(['safe', 'unsafe', 'authoring']);

/** Export kind recorded in `dist/catalog.json`. */
export const PublicExportKindSchema = Schema.Literals(['type', 'value']);

/** Public export metadata entry in `dist/catalog.json`. */
export const PublicExportSchema = Schema.Struct({
  kind: PublicExportKindSchema,
  declaration: Schema.NonEmptyString,
  task: Schema.optional(Schema.String),
  ownerHost: Schema.optional(Schema.String),
  preferredImport: Schema.optional(Schema.String),
  safetyTier: Schema.optional(SafetyTierSchema),
  canonicalRecipe: Schema.optional(Schema.String),
});

/** Recipe entry in `dist/catalog.json`. */
export const RecipeSchema = Schema.Struct({
  slug: Schema.NonEmptyString,
  title: Schema.NonEmptyString,
  description: Schema.NonEmptyString,
  path: Schema.NonEmptyString,
  story: Schema.NonEmptyString,
  imports: Schema.Array(Schema.String),
  task: Schema.optional(Schema.String),
  ownerHost: Schema.optional(Schema.String),
  preferredImport: Schema.optional(Schema.String),
  safetyTier: Schema.optional(SafetyTierSchema),
  canonicalRecipe: Schema.optional(Schema.String),
});

/** Validated `dist/catalog.json` artifact schema. */
export const CatalogSchema = Schema.Struct({
  package: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
  recipes: Schema.Array(RecipeSchema),
  entries: Schema.Record(Schema.String, Schema.Record(Schema.String, PublicExportSchema)),
});

export type CatalogArtifact = typeof CatalogSchema.Type;
export const decodeCatalog = Schema.decodeUnknownSync(CatalogSchema);

/** Single release asset record written to `elements-release.json`. */
export const ElementsReleaseAssetSchema = Schema.Struct({
  name: Schema.NonEmptyString,
  path: Schema.NonEmptyString,
  sha256: Schema.String.check(Schema.isPattern(SHA256_HEX_RE)),
  bytes: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});

/** Release metadata emitted by `scripts/elements-package.mts` and consumed by publication scripts. */
export const ElementsReleaseMetadataSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  version: Schema.String.check(Schema.isPattern(SEMVER_RE)),
  tag: Schema.String.check(Schema.isPattern(RELEASE_TAG_RE)),
  body: Schema.NonEmptyString,
  assets: Schema.Array(ElementsReleaseAssetSchema).check(Schema.isMinLength(1)),
});

export type ElementsReleaseAsset = typeof ElementsReleaseAssetSchema.Type;
export type ElementsReleaseMetadata = typeof ElementsReleaseMetadataSchema.Type;
export const decodeElementsReleaseMetadata = Schema.decodeUnknownSync(ElementsReleaseMetadataSchema);

/** Conditional or string export target in `package.json`. */
export const PackageExportTargetSchema = Schema.Union([
  Schema.NonEmptyString,
  Schema.Struct({
    types: Schema.optional(Schema.NonEmptyString),
    import: Schema.optional(Schema.NonEmptyString),
    default: Schema.optional(Schema.NonEmptyString),
  }),
]);

/** Root `package.json` schema validated by `scripts/elements-package.mts`. */
export const PackageManifestSchema = Schema.Struct({
  name: Schema.NonEmptyString,
  version: Schema.String.check(Schema.isPattern(SEMVER_RE)),
  description: Schema.optional(Schema.String),
  license: Schema.optional(Schema.String),
  type: Schema.optional(Schema.Literals(['module', 'commonjs'])),
  bin: Schema.optional(Schema.Record(Schema.String, Schema.NonEmptyString)),
  files: Schema.optional(Schema.Array(Schema.NonEmptyString)),
  sideEffects: Schema.optional(Schema.Union([Schema.Boolean, Schema.Array(Schema.NonEmptyString)])),
  scripts: Schema.Record(Schema.String, Schema.String),
  dependencies: Schema.Record(Schema.String, Schema.String),
  optionalDependencies: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  devDependencies: Schema.Record(Schema.String, Schema.String),
  peerDependencies: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  publishConfig: Schema.Struct({ access: Schema.Literals(['public', 'restricted']) }),
  exports: Schema.Record(Schema.String, PackageExportTargetSchema),
});

export type PackageManifest = typeof PackageManifestSchema.Type;
export const decodePackageManifest = Schema.decodeUnknownSync(PackageManifestSchema);

/** Registered chart names accepted by server/agent figure ingestion tooling. */
export const FigureChartNameSchema = Schema.Literals([
  'BarChart',
  'BridgeChart',
  'BreakdownBar',
  'ScatterPlot',
  'LineChart',
  'AreaChart',
  'SmallMultiples',
  'Sparkline',
  'Histogram',
  'ECDF',
  'IntervalPlot',
  'RankedBars',
  'BoxPlot',
  'ViolinPlot',
  'StripPlot',
  'Ridgeline',
  'Matrix',
  'TokenHeatmap',
  'ConfusionMatrix',
  'CorrelationMatrix',
  'AttentionMatrix',
  'CalendarHeatmap',
  'RelationGraph',
  'FlowDiagram',
  'AttributionGraph',
  'TreeDiagram',
  'Treemap',
  'Icicle',
  'Waterfall',
  'EventStrip',
  'CurveChart',
  'RunsChart',
  'SlopeChart',
  'BumpChart',
  'HorizonChart',
  'DotPlot',
  'DumbbellPlot',
  'BulletBar',
  'ContourPlot',
  'ScatterMatrix',
  'ParallelCoordinates',
  'EmbeddingMap',
  'DensityMap',
  'TokenExamples',
  'TokenPredictions',
  'TokenGrid',
  'TokenLinks',
  'ImageGrid',
  'AttributionOverlay',
  'ImageAtlas',
]);

/** Tooling-only strict schema for validating server/agent JSON figure specs before handing them to `<Figure />`. */
export const ToolingFigureSpecSchema = Schema.Struct({
  chart: FigureChartNameSchema,
  props: Schema.Record(Schema.String, Schema.Json),
});

export type ToolingFigureSpec = typeof ToolingFigureSpecSchema.Type;
export const decodeToolingFigureSpec = Schema.decodeUnknownSync(ToolingFigureSpecSchema);
