import {
  collectSpreadObjectExpressions,
  lineOf,
  staticPropertyKeyName,
  staticStringOf,
  toNodeArray,
} from './ast-utils.mjs';
import {
  ADHOC_LAYOUT_CLASS_RE,
  CLOSED_PAGE_COMPONENTS,
  COLOR_JSX_ATTR_NAMES,
  LEGACY_APP_SHELL_PROPS,
  REMOVED_PAGE_PROPS,
} from './constants.mjs';

/**
 * @typedef {import('./ast-utils.mjs').AstNode} AstNode
 *
 * @typedef {import('./non-js-files.mjs').CheckError} CheckError
 */

/**
 * Creates shared consumer prop & spread-props checkers (single source of truth across direct JSX attributes, JSX
 * spreads, and `createElement` prop objects).
 *
 * @param {{
 *   readonly rel: string;
 *   readonly source: string;
 *   readonly displayPackage: string;
 *   readonly isInternalFile: boolean;
 *   readonly isAuthoringFile: boolean;
 *   readonly errors: CheckError[];
 *   readonly checkRawHexColorNode: (
 *     rawNode: unknown,
 *     fallbackOffset: number,
 *     varInits?: ReadonlyMap<string, AstNode>,
 *     seenVars?: Set<string>,
 *   ) => void;
 *   readonly checkJsxColorAttrHex: (attrName: string, valueNode: unknown, propOffset: number) => void;
 * }} params File context and hex-color helpers.
 */
export function createPropRules({
  rel,
  source,
  displayPackage,
  isInternalFile,
  isAuthoringFile,
  errors,
  checkRawHexColorNode,
  checkJsxColorAttrHex,
}) {
  /**
   * Checks a single consumer prop (from a JSX attribute, JSX spread object, or `createElement` props object) for
   * reserved markers, raw hex colors, style/className overrides, inline styles, and removed page/shell props.
   *
   * @param {{
   *   readonly attrName: string;
   *   readonly valueNode: unknown;
   *   readonly propOffset: number;
   *   readonly rawTag: string;
   *   readonly canonical: string;
   *   readonly fromElements: boolean;
   *   readonly varInits?: ReadonlyMap<string, AstNode> | undefined;
   * }} entry Prop descriptor to inspect.
   */
  function checkConsumerPropEntry({ attrName, valueNode, propOffset, rawTag, canonical, fromElements, varInits }) {
    if (!isInternalFile) {
      if (COLOR_JSX_ATTR_NAMES.has(attrName)) {
        checkJsxColorAttrHex(attrName, valueNode, propOffset);
      }

      if (attrName.startsWith('data-mechane-')) {
        errors.push({
          file: rel,
          line: lineOf(source, propOffset),
          rule: 'mechane/no-reserved-markers',
          message: `Do not author reserved attribute "${attrName}" in consumer code. Fix: Remove "${attrName}"; ${displayPackage} owns all data-mechane-* markers.`,
        });
      }

      if (attrName === 'xstyle' || attrName === 'css') {
        errors.push({
          file: rel,
          line: lineOf(source, propOffset),
          rule: 'mechane/no-style-override',
          message: `Avoid style override prop "${attrName}" on <${rawTag}>. Fix: Remove "${attrName}" and rely on ${displayPackage} surface ownership.`,
        });
      }

      if (attrName === 'hideTitle') {
        errors.push({
          file: rel,
          line: lineOf(source, propOffset),
          rule: 'mechane/closed-page-body',
          message: `hideTitle is removed in ${displayPackage} 0.131.0. Fix: Remove hideTitle; standalone charts always render their title bar, and sole-surface tabs own their heading automatically.`,
        });
      }

      if (fromElements && canonical === 'SidebarSwitcher' && attrName === 'eyebrow') {
        errors.push({
          file: rel,
          line: lineOf(source, propOffset),
          rule: 'mechane/closed-page-body',
          message:
            'SidebarSwitcher.eyebrow is removed. Fix: Remove eyebrow; AppShell/MechaneApp derives the product label automatically.',
        });
      }

      if (fromElements && canonical === 'AppShell' && LEGACY_APP_SHELL_PROPS.has(attrName)) {
        errors.push({
          file: rel,
          line: lineOf(source, propOffset),
          rule: 'mechane/closed-page-body',
          message: `AppShell.${attrName} is removed. Fix: Pass coupled navigation={{ kind: 'single' | 'areas', ... }} (or use <MechaneApp>) so rail and sidebar stay locked together.`,
        });
      }

      if (fromElements && CLOSED_PAGE_COMPONENTS.has(canonical) && REMOVED_PAGE_PROPS.has(attrName)) {
        errors.push({
          file: rel,
          line: lineOf(source, propOffset),
          rule: 'mechane/closed-page-body',
          message: `<${canonical}> no longer accepts legacy "${attrName}". Fix: Pass closed surface descriptors via body={{ kind: 'single' | 'tabs' | 'route-tabs', ... }}.`,
        });
      }
    }

    if (attrName === 'className') {
      const classText = staticStringOf(valueNode);

      if (classText !== null) {
        const adhocClasses = classText
          .trim()
          .split(/\s+/)
          .filter((token) => ADHOC_LAYOUT_CLASS_RE.test(token));

        if (adhocClasses.length > 0) {
          errors.push({
            file: rel,
            line: lineOf(source, propOffset),
            rule: 'mechane/no-adhoc-layout-classname',
            message: `Avoid ad-hoc layout utility class(es) "${adhocClasses.join(' ')}" in className. Fix: Remove "${adhocClasses.join(' ')}" and compose ${displayPackage} surfaces directly.`,
          });
        } else if (!isInternalFile && classText.trim().length > 0) {
          errors.push({
            file: rel,
            line: lineOf(source, propOffset),
            rule: 'mechane/no-style-override',
            message: `Avoid consumer className="${classText.trim()}" override in mechane views. Fix: Remove className and use ${displayPackage} components.`,
          });
        }
      } else if (!isInternalFile) {
        errors.push({
          file: rel,
          line: lineOf(source, propOffset),
          rule: 'mechane/no-style-override',
          message: `Avoid dynamic className overrides in mechane views. Fix: Remove className and compose ${displayPackage} primitives.`,
        });
      }
    }

    if (attrName === 'style') {
      if (isAuthoringFile) {
        // Authoring roots may use data-driven inline styles (e.g. width: `${pct}%`), but still cannot hardcode hex colors.
        checkRawHexColorNode(valueNode, propOffset, varInits);
      } else {
        errors.push({
          file: rel,
          line: lineOf(source, propOffset),
          rule: 'mechane/no-inline-style',
          message: `Avoid inline style={...} overrides in mechane views (including CSS custom property overrides). Fix: Remove style={...} and use ${displayPackage} surfaces and tokens.`,
        });
      }
    }
  }

  /**
   * Inspects all properties on every object literal reachable from a JSX spread attribute or `createElement` props arg.
   *
   * @param {unknown} rawExpr Spread or props AST expression.
   * @param {number} fallbackOffset Source offset of the spread or call site.
   * @param {string} rawTag Element tag or component name.
   * @param {string} canonical Resolved canonical elements component name.
   * @param {boolean} fromElements Whether the element originates from `@mechane-ai/elements`.
   * @param {ReadonlyMap<string, AstNode>} [varInits] In-scope variable initializers.
   */
  function checkSpreadPropsObject(rawExpr, fallbackOffset, rawTag, canonical, fromElements, varInits) {
    if (isInternalFile) {
      return;
    }

    const candidates = collectSpreadObjectExpressions(rawExpr, varInits);

    for (const { obj, isResolvedRef } of candidates) {
      for (const prop of toNodeArray(obj.properties)) {
        if (prop.type !== 'Property') {
          continue;
        }

        const attrName = staticPropertyKeyName(prop);

        if (attrName.length === 0) {
          continue;
        }

        const propOffset = !isResolvedRef && typeof prop.start === 'number' ? prop.start : fallbackOffset;

        checkConsumerPropEntry({
          attrName,
          valueNode: prop.value,
          propOffset,
          rawTag,
          canonical,
          fromElements,
          varInits,
        });
      }
    }
  }

  return { checkConsumerPropEntry, checkSpreadPropsObject };
}
