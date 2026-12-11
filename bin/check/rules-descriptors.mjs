import {
  findProseMemberAccess,
  isAsyncFunctionNode,
  isForbiddenRefreshText,
  jsxTagName,
  lineOf,
  objectHasAnyKey,
  objectPropertyNode,
  objectPropertyString,
  propertyKeyName,
  staticQuasisTextOf,
  staticStringOf,
  toNode,
  toNodeArray,
  unwrapExpression,
} from './ast-utils.mjs';
import {
  ACTION_LABEL_KEYS,
  COLUMN_OBJECT_IDENTIFYING_KEYS,
  COMPOUND_AMPERSAND_LABEL_RE,
  HEX_COLOR_RE,
  MAX_COLUMN_LABEL_CHARS,
  MAX_TAB_LABEL_CHARS,
  MAX_TABLE_COLUMNS,
  MIN_COLUMN_ARRAY_MATCHES,
  NARRATING_UI_COPY_RE,
  RAW_JSON_TAB_RE,
  REFRESH_ICON_NAMES,
  SECTIONS_MAX,
  SYNC_LOCAL_ACTION_PROPS,
  VISIBLE_LOADING_COPY_RE,
} from './constants.mjs';

/**
 * @typedef {import('./ast-utils.mjs').AstNode} AstNode
 *
 * @typedef {import('./ast-utils.mjs').BlockScope} BlockScope
 *
 * @typedef {import('./non-js-files.mjs').CheckError} CheckError
 *
 * @typedef {import('./provenance.mjs').ResolvedSymbol} ResolvedSymbol
 */

/**
 * Creates descriptor, column, copy, hex-color, refresh-icon, and block-scope rule evaluators for a single file.
 *
 * @param {{
 *   readonly rel: string;
 *   readonly source: string;
 *   readonly displayPackage: string;
 *   readonly isInternalFile: boolean;
 *   readonly hasElementsImport: boolean;
 *   readonly errors: CheckError[];
 *   readonly resolveTag: (
 *     rawTag: string,
 *     shadowedLocals?: ReadonlySet<string>,
 *     symbolAliases?: ReadonlyMap<string, ResolvedSymbol>,
 *   ) => ResolvedSymbol;
 *   readonly resolveExprSymbol: (
 *     rawExpr: unknown,
 *     shadowedLocals?: ReadonlySet<string>,
 *     symbolAliases?: ReadonlyMap<string, ResolvedSymbol>,
 *   ) => ResolvedSymbol;
 * }} params File context and provenance resolvers.
 */
export function createDescriptorRules({
  rel,
  source,
  displayPackage,
  isInternalFile,
  hasElementsImport,
  errors,
  resolveTag,
  resolveExprSymbol,
}) {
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
  const reportedHexOffsets = new Set();

  /**
   * Checks an expression (StyleX call argument or inline style object) for raw hex color literals, resolving local
   * `const` references inside the file.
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

    const raw = toNode(rawNode);
    const node = raw?.type === 'JSXExpressionContainer' ? unwrapExpression(raw.expression) : unwrapExpression(rawNode);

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
   * Reports a raw hex color found on a JSX color attribute (`fill`, `stroke`, `color`, etc.).
   *
   * @param {string} attrName Attribute name.
   * @param {unknown} valueNode Attribute value AST node.
   * @param {number} propOffset Source character offset.
   */
  function checkJsxColorAttrHex(attrName, valueNode, propOffset) {
    const colorVal = staticStringOf(valueNode);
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
        message: `Table defines ${primaryCount} non-secondary columns (max ${MAX_TABLE_COLUMNS}). Fix: Mark overflow columns isSecondary: true or move secondary attributes to RecordPage detailsSurface.`,
      });
    }
  }

  /**
   * Checks tab descriptor arrays (`tabs: [...]` or `items: [...]`) for bloated labels, raw JSON tabs, and compound `&`.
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
            message: `Do not expose a top-level "${trimmed}" tab. Fix: Remove the "${trimmed}" tab and pass rawPayload={record} to detailsSurface({ fields, rawPayload }) inside a primary tab.`,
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
        message: `Visible loading copy "${trimmed}" is forbidden. Fix: Remove "${trimmed}" and rely on closed surface placeholders or <ReadView placeholder={<DataTablePlaceholder />} ... />.`,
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
        message: `Table secondary text accesses prose field ".${proseField}". Fix: Replace ".${proseField}" with a short identifier or metadata field and move prose to RecordPage detailsSurface.`,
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

  return {
    checkRawHexColorNode,
    checkJsxColorAttrHex,
    findRefreshIconInChildren,
    findRefreshIconInExpr,
    flushBlockScope,
    objectSpreadsTableColumn,
    checkRawColumnCell,
    checkColumnLabelLength,
    checkDuplicateDescriptorIds,
    checkAsyncSyncActionDescriptor,
    checkColumnArray,
    checkTabLabels,
    checkVisibleLoadingCopy,
    checkNarratingCopy,
    checkSecondaryProse,
    checkActionSpecObject,
  };
}
