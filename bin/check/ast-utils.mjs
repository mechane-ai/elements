import {
  FETCH_CALLEE_NAMES,
  FORBIDDEN_REFRESH_WORDS,
  FUNCTION_NODE_TYPES,
  METRIC_TEMPLATE_PATTERNS,
  PROSE_FIELD_NAMES,
  REFRESH_MODIFIER_WORDS,
  REFRESH_MODIFIER_WORDS_MIN,
  REFRESH_WORDS_MAX,
  SKIPPED_AST_KEYS,
  TRIVIAL_UNSAFE_REASONS,
  UNSAFE_COMPOUND_ROOT_PARTS,
  UNSAFE_REASON_CHARS_MIN,
} from './constants.mjs';

/**
 * @typedef {Record<string, unknown>} AstNode
 *
 * @typedef {{
 *   readonly bodyOffsets: number[];
 *   readonly returnBranches: number[][];
 *   readonly activeBranch: number[] | null;
 * }} BlockScope
 */

/**
 * Narrow an unknown value to a plain object record when possible.
 *
 * @param {unknown} value Candidate AST value.
 * @returns {AstNode | null} Object record or null.
 */
export function toNode(value) {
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
export function toNodeArray(value) {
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
 * Unwraps a TypeScript assertion expression (`as const`, `satisfies ...`, parenthesized expression) to its inner AST
 * node.
 *
 * @param {unknown} rawExpr Expression AST node.
 * @returns {AstNode | null} Inner expression AST node or null.
 */
export function unwrapExpression(rawExpr) {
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
 * Extracts a named function node from a `FunctionDeclaration` or function-initialized `VariableDeclarator`.
 *
 * @param {AstNode} record Candidate AST node.
 * @returns {{ readonly name: string; readonly fnNode: AstNode } | null} Extracted name and function node, or null.
 */
export function extractNamedFunction(record) {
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
export function createBlockScope() {
  return { bodyOffsets: [], returnBranches: [], activeBranch: null };
}

/**
 * Computes 1-based line number for a string index.
 *
 * @param {string} source File source text.
 * @param {number} offset Zero-based character offset into source.
 * @returns {number} One-based line number.
 */
export function lineOf(source, offset) {
  return source.slice(0, offset).split('\n').length;
}

/**
 * Returns true if the given label string looks like a manual Refresh/Reload/Refetch action.
 *
 * @param {string} label Raw action label text.
 * @returns {boolean} Whether the label is a forbidden manual refresh label.
 */
export function isForbiddenRefreshText(label) {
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
export function jsxTagName(rawNameNode) {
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
export function staticStringOf(rawNode) {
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
export function leadingStaticTextOf(rawNode) {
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
export function staticQuasisTextOf(rawNode) {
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
export function isMetricTemplateLiteral(templateNode) {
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
export function findMetricTemplateOffset(rawNode) {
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
export function isValidStaticReason(rawNode) {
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
export function propertyKeyName(prop) {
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
export function staticPropertyKeyName(prop) {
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
export function objectPropertyNode(rawExpr, propName) {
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
export function objectPropertyString(rawExpr, propName) {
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
export function objectHasAnyKey(objExpr, keySet) {
  return toNodeArray(objExpr.properties).some((prop) => prop.type === 'Property' && keySet.has(propertyKeyName(prop)));
}

/**
 * Collects plain static text inside a JSXElement's children.
 *
 * @param {ReadonlyArray<AstNode>} children JSXElement.children array.
 * @returns {string} Concatenated static text.
 */
export function jsxStaticText(children) {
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
export function getJsxAttr(opening, attrName) {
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
export function containsMapCall(value) {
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
export function countMatchingJsx(value, matches) {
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
export function findProseMemberAccess(value) {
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
export function containsJsx(value) {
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
export function collectPatternIdentifiers(rawPattern, out) {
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
export function isAsyncFunctionNode(rawNode) {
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
export function readCalleeName(rawCallee) {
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
export function containsFetchCall(value, localHelpers) {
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
export function requiresUnsafeReasonTag(canonical, fromUnsafe) {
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
export function findEphemeralEffectFetch(fnNode, fnName) {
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

  for (const call of effectCalls) {
    if (containsFetchCall(call.callback, localFetchHelpers)) {
      return call.offset;
    }
  }

  return null;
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
export function collectSpreadObjectExpressions(rawExpr, varInits, seenVars, isResolvedRef = false) {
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
