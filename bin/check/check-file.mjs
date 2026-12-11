import { readFileSync } from 'node:fs';
import { extname, relative } from 'node:path';
import { parseSync } from 'oxc-parser';
import {
  collectPatternIdentifiers,
  containsMapCall,
  countMatchingJsx,
  createBlockScope,
  extractNamedFunction,
  findEphemeralEffectFetch,
  findMetricTemplateOffset,
  getJsxAttr,
  isAsyncFunctionNode,
  isForbiddenRefreshText,
  isValidStaticReason,
  jsxStaticText,
  jsxTagName,
  leadingStaticTextOf,
  lineOf,
  objectHasAnyKey,
  objectPropertyNode,
  objectPropertyString,
  propertyKeyName,
  readCalleeName,
  requiresUnsafeReasonTag,
  staticQuasisTextOf,
  staticStringOf,
  toNode,
  toNodeArray,
  unwrapExpression,
} from './ast-utils.mjs';
import {
  ACTION_BUTTON_NAMES,
  ACTION_OBJECT_KEYS,
  ACTION_PROP_NAMES,
  BLOCK_COMPONENT_NAMES,
  COLUMN_OBJECT_IDENTIFYING_KEYS,
  COLUMN_OBJECT_KEYS,
  DATA_LAYER_DIR_RE,
  DATA_SURFACE_NAMES,
  DESCRIPTOR_ARRAY_KEYS,
  DUAL_CONTROLLED_PAIRS,
  FETCH_CALLEE_NAMES,
  GLOBAL_FETCH_OBJECTS,
  HEADER_BADGE_COMPONENTS,
  HEX_HASH_OR_UUID_RE,
  HTML_EXTENSIONS,
  JSX_EXTENSIONS,
  MAX_EMPTY_STATE_BODY_CHARS,
  MAX_METRIC_DETAIL_CHARS,
  MAX_METRIC_GRID_ITEMS,
  MAX_NAV_LABEL_CHARS,
  NARRATING_COPY_PROPS,
  NARRATING_COPY_TEXT_COMPONENTS,
  NAV_TEXT_COMPONENTS,
  PAGE_ARCHETYPE_NAMES,
  PAGE_HEADER_HOST_COMPONENTS,
  PAGE_HEADER_SLOTS,
  RAW_HTML_CONTROL_TAGS,
  SEGMENTED_ITEMS_MAX,
  SEGMENTED_ITEMS_MIN,
  SKIPPED_AST_KEYS,
  STATIC_REASON_PROP_NAMES,
  STYLESHEET_EXTENSIONS,
  SYNC_LOCAL_ACTION_PROPS,
  TABLE_HOST_COMPONENTS,
  TEST_OR_STORY_RE,
  UI_PAGE_OR_COMPONENT_DIR_RE,
  UNSAFE_REASON_CHARS_MIN,
  VISIBLE_LOADING_PROPS,
  rawHtmlControlFix,
} from './constants.mjs';
import { checkHtmlFile, checkStylesheetFile } from './non-js-files.mjs';
import { createFileProvenance } from './provenance.mjs';
import { createDescriptorRules } from './rules-descriptors.mjs';
import { createPropRules } from './rules-props.mjs';
import { isInAuthoringRoot, isInternalElementsPath } from './specifiers.mjs';

/**
 * @typedef {import('./ast-utils.mjs').AstNode} AstNode
 *
 * @typedef {import('./ast-utils.mjs').BlockScope} BlockScope
 *
 * @typedef {import('./non-js-files.mjs').CheckConfig} CheckConfig
 *
 * @typedef {import('./non-js-files.mjs').CheckError} CheckError
 *
 * @typedef {import('./non-js-files.mjs').UnsafeRef} UnsafeRef
 *
 * @typedef {import('./provenance.mjs').ResolvedSymbol} ResolvedSymbol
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
 * Checks a single source, stylesheet, or HTML file for mechane elements grammar and architecture violations.
 *
 * @param {string} filePath Absolute file path.
 * @param {CheckConfig} config Resolved check configuration.
 * @returns {{ readonly errors: ReadonlyArray<CheckError>; readonly unsafeRefs: ReadonlyArray<UnsafeRef> }} Findings.
 */
export function checkFile(filePath, config) {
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
  /** @type {Set<number>} */
  const reportedFetchLines = new Set();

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

  const provenance = createFileProvenance({
    filePath,
    rel,
    source,
    parsed,
    config,
    isInternalFile,
    isAuthoringFile,
    errors,
    unsafeRefs,
  });

  const {
    hasElementsImport,
    hasTanstackCacheImport,
    checkModuleSpecifier,
    isStylexColorFactoryCall,
    resolveTag,
    resolveExprSymbol,
    collectScopeBindings,
  } = provenance;

  const descriptorRules = createDescriptorRules({
    rel,
    source,
    displayPackage,
    isInternalFile,
    hasElementsImport,
    errors,
    resolveTag,
    resolveExprSymbol,
  });

  const {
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
  } = descriptorRules;

  const { checkConsumerPropEntry, checkSpreadPropsObject } = createPropRules({
    rel,
    source,
    displayPackage,
    isInternalFile,
    isAuthoringFile,
    errors,
    checkRawHexColorNode,
    checkJsxColorAttrHex,
  });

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
              message: `Do not nest <${canonical}> inside <${enclosingArchetype}>. Fix: Keep one page archetype per route and compose secondary views with sectionsSurface or tabs inside <${enclosingArchetype}>.`,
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
                'DataTable requires a static query={{ mode: "static", reason: "..." }}. Fix: Replace <DataTable> with collectionSurface or <CollectionSection> so search and filters fuse into the header, or pass query={{ mode: "static", reason: "..." }}.',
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
            message: `Do not wrap <${canonical}> inside a Panel card. Fix: Remove the wrapping Panel and pass closed surface descriptors (such as collectionSurface, chartSurface, contentSurface, or sectionsSurface) into WorkspacePage, CollectionPage, or RecordPage body.`,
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
            message: `Do not render <${canonical}> inside the top page navbar/toolbar. Fix: Remove <${canonical}> from the 48px navbar and pass status={{ label, tone }} (or freshness) on the page archetype instead.`,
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
              message: `MetricGrid renders ${metricCount} <Metric> items (max ${MAX_METRIC_GRID_ITEMS}). Fix: Trim <MetricGrid> to 3-5 primary metrics and move secondary stats into detailsSurface.`,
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
                  'Do not render <NavigationRail> with 1 or fewer links. Fix: Remove <NavigationRail> and pass coupled navigation={{ kind: "single", ... }} on <AppShell> or <MechaneApp>.',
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
          // SidebarSwitcher.eyebrow is rejected by mechane/closed-page-body; avoid double-firing concise-ui-labels on it.
          const checkedProps = canonical === 'SidebarBrand' ? ['title', 'subtitle'] : ['title'];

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
                  message: `SidebarBrand subtitle contains raw hash or UUID "${hashMatch[0]}". Fix: Replace the subtitle with a short human-readable environment/scope name and move build/commit identifiers into detailsSurface or Settings.`,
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

      if (!isAuthoringFile && isJsxFile && hasElementsImport && RAW_HTML_CONTROL_TAGS.has(rawTag)) {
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

        if (!isInternalFile && rawTag === 'style') {
          errors.push({
            file: rel,
            line: lineOf(source, startOffset),
            rule: 'mechane/no-style-injection',
            message: `Avoid inline <style> tags in JSX. Fix: Remove <style> and compose ${displayPackage} primitives.`,
          });
        }

        for (const attr of toNodeArray(opening.attributes)) {
          if (attr.type === 'JSXSpreadAttribute') {
            if (!isInternalFile) {
              const spreadOffset = typeof attr.start === 'number' ? attr.start : startOffset;

              checkSpreadPropsObject(attr.argument, spreadOffset, rawTag, canonical, fromElements, context.varInits);
            }

            continue;
          }

          if (attr.type !== 'JSXAttribute') {
            continue;
          }

          const attrNameRecord = toNode(attr.name);
          const attrName = typeof attrNameRecord?.name === 'string' ? attrNameRecord.name : '';
          const propOffset = typeof attr.start === 'number' ? attr.start : startOffset;

          checkConsumerPropEntry({
            attrName,
            valueNode: attr.value,
            propOffset,
            rawTag,
            canonical,
            fromElements,
            varInits: context.varInits,
          });
        }

        if (!isInternalFile) {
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
