import type {
  Catalog,
  CatalogLookupOptions,
  CatalogLookupResult,
  EnrichedExport,
  EnrichedRecipe,
  PublicExport,
  Recipe,
} from './catalog.d.mts';

export declare function enrichRecipe(recipe: Recipe): EnrichedRecipe;
export declare function enrichExport(
  name: string,
  specifier: string,
  member: PublicExport,
  recipes: ReadonlyArray<EnrichedRecipe>,
): EnrichedExport;
export declare function lookup(catalog: Catalog, query: string, options?: CatalogLookupOptions): CatalogLookupResult;
export declare function runCatalog(catalog: Catalog): void;
