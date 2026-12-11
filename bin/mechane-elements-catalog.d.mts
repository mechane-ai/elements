export type SafetyTier = 'safe' | 'unsafe' | 'authoring';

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
  /** Optional facade package name used to project module specifiers and example code imports. */
  readonly packageName?: string | undefined;
  /** Optional root directory for resolving recipe files (defaults to the elements package root). */
  readonly packageRoot?: string | undefined;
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

export type CatalogCliOptions = {
  readonly catalog?: Catalog | undefined;
  readonly catalogPath?: string | undefined;
  readonly cwd?: string | undefined;
  readonly packageName?: string | undefined;
  readonly packageRoot?: string | undefined;
  readonly all?: boolean | undefined;
};

export type CatalogCliResult = { readonly ok: boolean; readonly output: string };

export declare function enrichRecipe(recipe: Recipe, packageNames?: ReadonlyArray<string>): EnrichedRecipe;
export declare function enrichExport(
  name: string,
  specifier: string,
  member: PublicExport,
  recipes: ReadonlyArray<EnrichedRecipe>,
  packageNames?: ReadonlyArray<string>,
): EnrichedExport;
export declare function projectCatalogForPackage(catalog: Catalog, packageName: string): Catalog;
export declare function lookupCatalog(
  catalog: Catalog,
  query: string,
  options?: CatalogLookupOptions,
): CatalogLookupResult;
export declare function lookup(catalog: Catalog, query: string, options?: CatalogLookupOptions): CatalogLookupResult;
export declare function runCatalogCli(argv?: ReadonlyArray<string>, defaults?: CatalogCliOptions): CatalogCliResult;
export declare function runCatalog(
  catalog: Catalog,
  argv?: ReadonlyArray<string>,
  defaults?: Omit<CatalogCliOptions, 'catalog'>,
): void;
