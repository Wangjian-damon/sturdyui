import { relative, resolve } from 'node:path';
import * as babel from '@babel/core';
import type { PluginObj } from '@babel/core';
import * as t from '@babel/types';

export interface SourceLocPluginOptions {
  repoRoot?: string;
  /** Optional mapping from JSX component/element tag or line to data-sturdy-id */
  intentIdByLine?: Record<number, string>;
}

function isFragmentOpeningElement(opening: t.JSXOpeningElement): boolean {
  const name = opening.name;
  if (t.isJSXIdentifier(name)) {
    return name.name === 'Fragment';
  }
  if (t.isJSXMemberExpression(name)) {
    return (
      t.isJSXIdentifier(name.property) && name.property.name === 'Fragment'
    );
  }
  return false;
}

function hasAttribute(opening: t.JSXOpeningElement, attrName: string): boolean {
  return opening.attributes.some(
    (attr) =>
      t.isJSXAttribute(attr) &&
      t.isJSXIdentifier(attr.name) &&
      attr.name.name === attrName
  );
}

/**
 * Babel AST plugin that injects `data-sturdy-loc="rel/path.tsx:line:col"` onto JSXOpeningElements
 * (skipping Fragments) while preserving any existing `data-sturdy-id` or injecting mapped IDs.
 */
export function createSourceLocBabelPlugin(
  options: SourceLocPluginOptions = {}
): PluginObj {
  return {
    name: 'sturdyui-source-loc-injector',
    visitor: {
      JSXOpeningElement(path, state) {
        const node = path.node;
        if (isFragmentOpeningElement(node)) {
          return;
        }

        const loc = node.loc?.start;
        if (!loc) return;

        const rawFilename = state.file.opts.filename ?? 'unknown.tsx';
        const relPath = options.repoRoot
          ? relative(resolve(options.repoRoot), resolve(rawFilename))
              .split('\\')
              .join('/')
          : rawFilename.split('\\').join('/');

        if (!hasAttribute(node, 'data-sturdy-loc')) {
          const locStr = `${relPath}:${loc.line}:${loc.column}`;
          node.attributes.push(
            t.jsxAttribute(t.jsxIdentifier('data-sturdy-loc'), t.stringLiteral(locStr))
          );
        }

        const mappedId = options.intentIdByLine?.[loc.line];
        if (mappedId && !hasAttribute(node, 'data-sturdy-id')) {
          node.attributes.push(
            t.jsxAttribute(t.jsxIdentifier('data-sturdy-id'), t.stringLiteral(mappedId))
          );
        }
      },
    },
  };
}

/**
 * Transforms a TSX/JSX source string by injecting `data-sturdy-loc` source coordinates
 * without altering runtime semantics or requiring any extra Babel presets.
 */
export function transformJsxWithSourceLoc(
  code: string,
  filename: string,
  options: SourceLocPluginOptions = {}
): string {
  const result = babel.transformSync(code, {
    filename,
    babelrc: false,
    configFile: false,
    parserOpts: {
      plugins: ['jsx', 'typescript'],
    },
    plugins: [createSourceLocBabelPlugin(options)],
    retainLines: false,
  });

  if (!result?.code) {
    throw new Error(`Babel source-loc transform failed for ${filename}`);
  }
  return result.code;
}
