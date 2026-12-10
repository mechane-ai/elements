export type SafetyTier = 'safe' | 'unsafe';

export type Recipe = {
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly path: string;
  readonly story: string;
  readonly imports: ReadonlyArray<string>;
  readonly task?: string | undefined;
  readonly ownerHost?: string | undefined;
  readonly preferredImport?: string | undefined;
  readonly safetyTier?: SafetyTier | undefined;
  readonly canonicalRecipe?: string | undefined;
};

export type EnrichedRecipe = Recipe & {
  readonly task: string;
  readonly ownerHost: string;
  readonly preferredImport: string;
  readonly safetyTier: SafetyTier;
  readonly canonicalRecipe: string;
};

export type PublicExport = {
  readonly kind: 'type' | 'value';
  readonly declaration: string;
  readonly task?: string | undefined;
  readonly ownerHost?: string | undefined;
  readonly preferredImport?: string | undefined;
  readonly safetyTier?: SafetyTier | undefined;
  readonly canonicalRecipe?: string | undefined;
};

export type EnrichedExport = PublicExport & {
  readonly name: string;
  readonly specifier: string;
  readonly task: string;
  readonly ownerHost: string;
  readonly preferredImport: string;
  readonly safetyTier: SafetyTier;
  readonly canonicalRecipe: string;
};

export type Catalog = {
  readonly package: string;
  readonly version: string;
  readonly recipes: ReadonlyArray<Recipe>;
  readonly entries: Readonly<Record<string, Readonly<Record<string, PublicExport>>>>;
};

export type CatalogLookupOptions = {
  /** When `true`, returns all matching alternative recipes and authoring/unsafe primitives instead of 1 canonical path. */
  readonly all?: boolean | undefined;
};

export type CatalogLookupResult = {
  readonly package: string;
  readonly version: string;
  readonly recipes: ReadonlyArray<EnrichedRecipe>;
  readonly recommended?: EnrichedRecipe | undefined;
  readonly exports?: ReadonlyArray<EnrichedExport> | undefined;
  readonly example?: string | undefined;
  readonly alternativesAvailable?: number | undefined;
};
