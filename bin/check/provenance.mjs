import {
  collectPatternIdentifiers,
  lineOf,
  propertyKeyName,
  staticStringOf,
  toNode,
  toNodeArray,
  unwrapExpression,
} from './ast-utils.mjs';
import {
  CONSUMER_STYLE_AUTHORING_PACKAGES,
  STYLEX_COLOR_CALL_NAMES,
  STYLEX_PACKAGE,
  STYLESHEET_SPECIFIER_RE,
  TANSTACK_CACHE_PACKAGES,
} from './constants.mjs';
import {
  isApprovedLocalStylesheetImport,
  isApprovedStylesheetSpecifier,
  isAuthoringOnlySpecifier,
  isElementsSpecifier,
  isUnsafeSpecifier,
  matchedForbiddenPackage,
} from './specifiers.mjs';

/**
 * @typedef {import('./ast-utils.mjs').AstNode} AstNode
 *
 * @typedef {import('./non-js-files.mjs').CheckConfig} CheckConfig
 *
 * @typedef {import('./non-js-files.mjs').CheckError} CheckError
 *
 * @typedef {import('./non-js-files.mjs').UnsafeRef} UnsafeRef
 *
 * @typedef {{ readonly canonical: string; readonly fromElements: boolean; readonly fromUnsafe: boolean }} ResolvedSymbol
 */

/**
 * Initializes module import tracking, specifier validation, and symbol/scope provenance helpers for a single file.
 *
 * @param {{
 *   readonly filePath: string;
 *   readonly rel: string;
 *   readonly source: string;
 *   readonly parsed: { readonly module: { readonly staticImports: ReadonlyArray<any>; readonly staticExports: ReadonlyArray<any> } };
 *   readonly config: CheckConfig;
 *   readonly isInternalFile: boolean;
 *   readonly isAuthoringFile: boolean;
 *   readonly errors: CheckError[];
 *   readonly unsafeRefs: UnsafeRef[];
 * }} params File context.
 */
export function createFileProvenance({
  filePath,
  rel,
  source,
  parsed,
  config,
  isInternalFile,
  isAuthoringFile,
  errors,
  unsafeRefs,
}) {
  const displayPackage = config.displayPackage;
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

  return {
    hasElementsImport,
    hasTanstackCacheImport,
    checkModuleSpecifier,
    isStylexColorFactoryCall,
    resolveTag,
    resolveExprSymbol,
    collectScopeBindings,
  };
}
