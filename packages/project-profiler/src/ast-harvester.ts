import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { basename, extname, relative, resolve } from 'node:path';
import {
  Node,
  Project,
  SyntaxKind,
  type InterfaceDeclaration,
  type ObjectLiteralExpression,
  type ParameterDeclaration,
  type SourceFile,
  type TypeAliasDeclaration,
  type TypeLiteralNode,
} from 'ts-morph';
import {
  ComponentManifestSchema,
  type ComponentManifest,
  type ComponentManifestEntry,
  type ComponentPropSpec,
  type TargetDialect,
} from '@sturdyui/protocol';

export interface AstHarvestOptions {
  repoRoot: string;
  targetDialect: TargetDialect;
  componentGlobs?: string[];
  pageGlobs?: string[];
}

function toPosixPath(p: string): string {
  return p.split('\\').join('/');
}

function extractJsDocDescription(node: Node): string | undefined {
  if (!Node.isJSDocable(node)) return undefined;
  const docs = node.getJsDocs();
  if (docs.length === 0) return undefined;
  const text = docs
    .map((d) => d.getDescription().trim())
    .filter(Boolean)
    .join(' ');
  return text.length > 0 ? text : undefined;
}

function extractDefaultParamValues(sourceFile: SourceFile): Map<string, string> {
  const defaults = new Map<string, string>();
  const inspectParam = (param: ParameterDeclaration) => {
    const nameNode = param.getNameNode();
    if (Node.isObjectBindingPattern(nameNode)) {
      for (const elem of nameNode.getElements()) {
        const init = elem.getInitializer();
        if (init) {
          defaults.set(elem.getName(), init.getText().trim());
        }
      }
    }
  };

  for (const fn of sourceFile.getFunctions()) {
    fn.getParameters().forEach(inspectParam);
  }
  for (const varDecl of sourceFile.getVariableDeclarations()) {
    const init = varDecl.getInitializer();
    if (init && (Node.isArrowFunction(init) || Node.isFunctionExpression(init))) {
      init.getParameters().forEach(inspectParam);
    }
  }
  return defaults;
}

function extractPropsFromMembers(
  propNode: InterfaceDeclaration | TypeLiteralNode,
  defaults: Map<string, string>
): { props: Record<string, ComponentPropSpec>; slots: string[] } {
  const props: Record<string, ComponentPropSpec> = {};
  const slots: string[] = [];

  for (const propSig of propNode.getProperties()) {
    const name = propSig.getName().replace(/^['"]|['"]$/g, '');
    const typeText = propSig.getTypeNode()?.getText().trim() ?? 'unknown';
    const required = !propSig.hasQuestionToken();
    const description = extractJsDocDescription(propSig);
    const defaultValueText = defaults.get(name);

    props[name] = {
      typeText,
      required,
      ...(defaultValueText !== undefined ? { defaultValueText } : {}),
      ...(description ? { description } : {}),
    };

    if (name === 'children' || /ReactNode|JSX\.Element/i.test(typeText)) {
      slots.push(name);
    }
  }

  return { props, slots };
}

function findPropsSpec(
  sourceFile: SourceFile,
  componentName: string,
  defaults: Map<string, string>
): { props: Record<string, ComponentPropSpec>; slots: string[] } {
  const targetPropsNames = new Set([`${componentName}Props`, 'Props']);

  const iface =
    sourceFile.getInterfaces().find((i) => targetPropsNames.has(i.getName())) ??
    sourceFile.getInterfaces().find((i) => i.getName().endsWith('Props'));
  if (iface) {
    return extractPropsFromMembers(iface, defaults);
  }

  const alias: TypeAliasDeclaration | undefined =
    sourceFile.getTypeAliases().find((a) => targetPropsNames.has(a.getName())) ??
    sourceFile.getTypeAliases().find((a) => a.getName().endsWith('Props'));
  const typeNode = alias?.getTypeNode();
  if (typeNode && Node.isTypeLiteral(typeNode)) {
    return extractPropsFromMembers(typeNode, defaults);
  }

  return { props: {}, slots: [] };
}

function detectExportedComponents(
  sourceFile: SourceFile
): Array<{ name: string; exportKind: 'named' | 'default'; description?: string }> {
  const found = new Map<
    string,
    { name: string; exportKind: 'named' | 'default'; description?: string }
  >();

  for (const fn of sourceFile.getFunctions()) {
    const name = fn.getName();
    if (!name || !/^[A-Z]/.test(name)) continue;
    if (fn.isDefaultExport()) {
      found.set(name, {
        name,
        exportKind: 'default',
        description: extractJsDocDescription(fn),
      });
    } else if (fn.isExported()) {
      found.set(name, {
        name,
        exportKind: 'named',
        description: extractJsDocDescription(fn),
      });
    }
  }

  for (const stmt of sourceFile.getVariableStatements()) {
    if (!stmt.isExported()) continue;
    const stmtDesc = extractJsDocDescription(stmt);
    for (const decl of stmt.getDeclarations()) {
      const name = decl.getName();
      if (!/^[A-Z]/.test(name)) continue;
      found.set(name, {
        name,
        exportKind: 'named',
        description: stmtDesc,
      });
    }
  }

  if (found.size === 0) {
    const stem = basename(sourceFile.getFilePath(), extname(sourceFile.getFilePath()));
    if (/^[A-Z]/.test(stem)) {
      const hasDefaultExport = sourceFile.getExportAssignments().some((e) => !e.isExportEquals());
      found.set(stem, {
        name: stem,
        exportKind: hasDefaultExport ? 'default' : 'named',
      });
    }
  }

  return [...found.values()];
}

function resolveGlobPatterns(repoRoot: string, patterns: string[]): string[] {
  return patterns.map((p) => resolve(repoRoot, p));
}

function expandBraces(pattern: string): string[] {
  const match = /\{([^{}]+)\}/.exec(pattern);
  if (!match) return [pattern];
  const prefix = pattern.slice(0, match.index);
  const suffix = pattern.slice(match.index + match[0].length);
  const alts = match[1]!.split(',');
  const results: string[] = [];
  for (const alt of alts) {
    results.push(...expandBraces(`${prefix}${alt}${suffix}`));
  }
  return results;
}

function globPatternToRegex(pattern: string): RegExp {
  const norm = toPosixPath(pattern).replace(/^\.\//, '');
  let regexStr = '^';
  for (let i = 0; i < norm.length; i += 1) {
    const ch = norm[i]!;
    if (ch === '*' && norm[i + 1] === '*') {
      if (norm[i + 2] === '/') {
        regexStr += '(?:.*/)?';
        i += 2;
      } else {
        regexStr += '.*';
        i += 1;
      }
    } else if (ch === '*') {
      regexStr += '[^/]*';
    } else if (ch === '?') {
      regexStr += '[^/]';
    } else if (/[.+^$()|[\]\\]/.test(ch)) {
      regexStr += `\\${ch}`;
    } else {
      regexStr += ch;
    }
  }
  regexStr += '$';
  return new RegExp(regexStr);
}

function collectMatchingVueFiles(absRoot: string, globs: readonly string[]): string[] {
  const regexes = globs.flatMap(expandBraces).map(globPatternToRegex);
  const matched: string[] = [];

  const walk = (dir: string): void => {
    const entries = readdirSync(dir).sort();
    for (const name of entries) {
      if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) {
        continue;
      }
      const fullPath = resolve(dir, name);
      const st = lstatSync(fullPath);
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) {
        walk(fullPath);
      } else if (st.isFile() && name.toLowerCase().endsWith('.vue')) {
        const rel = toPosixPath(relative(absRoot, fullPath));
        if (regexes.some((rx) => rx.test(rel))) {
          matched.push(fullPath);
        }
      }
    }
  };

  walk(absRoot);
  return matched;
}

function stripHtmlCommentsPreserveLines(content: string): string {
  return content.replace(/<!--[\s\S]*?-->/g, (match) =>
    match.replace(/[^\n]/g, ' ')
  );
}

function extractVueOuterTemplate(sfcContent: string): string {
  const openMatch = /<template\b[^>]*>/i.exec(sfcContent);
  if (!openMatch) return '';
  const bodyStart = openMatch.index + openMatch[0].length;
  let depth = 1;
  const scanner = /<!--[\s\S]*?-->|<(\/?)template\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi;
  scanner.lastIndex = bodyStart;
  let m: RegExpExecArray | null;
  while ((m = scanner.exec(sfcContent)) !== null) {
    if (m[0].startsWith('<!--')) continue;
    if (m[1] === '/') {
      depth -= 1;
      if (depth === 0) {
        return sfcContent.slice(bodyStart, m.index);
      }
    } else if (!/\/\s*>$/.test(m[0])) {
      depth += 1;
    }
  }
  return '';
}

function extractVueScriptBody(sfcContent: string): string {
  const nonSetup: string[] = [];
  const setup: string[] = [];
  const regex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(sfcContent)) !== null) {
    const body = m[2] ?? '';
    if (/\bsetup\b/i.test(m[1] ?? '')) {
      setup.push(body);
    } else {
      nonSetup.push(body);
    }
  }
  return [...nonSetup, ...setup].join('\n');
}

function extractObjectLiteralDefaults(obj: ObjectLiteralExpression): Map<string, string> {
  const defaults = new Map<string, string>();
  for (const prop of obj.getProperties()) {
    if (Node.isPropertyAssignment(prop)) {
      const name = prop.getName().replace(/^['"]|['"]$/g, '');
      const init = prop.getInitializer();
      if (init) {
        defaults.set(name, init.getText().trim());
      }
    }
  }
  return defaults;
}

function extractVueSfcComponentSpec(
  project: Project,
  filePath: string,
  sfcContent: string
): {
  props: Record<string, ComponentPropSpec>;
  slots: string[];
  description?: string;
} {
  const templateBody = extractVueOuterTemplate(sfcContent);
  const slots = new Set<string>();
  const slotRegex = /<slot\b([^>]*)\/?>/gi;
  let sm: RegExpExecArray | null;
  while ((sm = slotRegex.exec(templateBody)) !== null) {
    const nameMatch = /\bname\s*=\s*['"]([^'"]+)['"]/i.exec(sm[1] ?? '');
    slots.add(nameMatch ? nameMatch[1]! : 'default');
  }

  const scriptBody = extractVueScriptBody(sfcContent);
  if (!scriptBody.trim()) {
    return { props: {}, slots: [...slots] };
  }

  const sf = project.createSourceFile(
    `__sturdyui_vue_sfc_${basename(filePath, '.vue')}.ts`,
    scriptBody,
    { overwrite: true }
  );

  try {
    const defaults = new Map<string, string>();
    const calls = sf.getDescendantsOfKind(SyntaxKind.CallExpression);

    for (const call of calls) {
      if (call.getExpression().getText().trim() === 'withDefaults') {
        const defaultArg = call.getArguments()[1];
        if (defaultArg && Node.isObjectLiteralExpression(defaultArg)) {
          for (const [k, v] of extractObjectLiteralDefaults(defaultArg)) {
            defaults.set(k, v);
          }
        }
      }
    }

    const definePropsCall = calls.find(
      (c) => c.getExpression().getText().trim() === 'defineProps'
    );
    let props: Record<string, ComponentPropSpec> = {};

    if (definePropsCall) {
      const typeArg = definePropsCall.getTypeArguments()[0];
      if (typeArg) {
        if (Node.isTypeLiteral(typeArg)) {
          props = extractPropsFromMembers(typeArg, defaults).props;
        } else if (Node.isTypeReference(typeArg)) {
          const refName = typeArg.getTypeName().getText().trim();
          const iface = sf.getInterface(refName);
          if (iface) {
            props = extractPropsFromMembers(iface, defaults).props;
          } else {
            const alias = sf.getTypeAlias(refName)?.getTypeNode();
            if (alias && Node.isTypeLiteral(alias)) {
              props = extractPropsFromMembers(alias, defaults).props;
            }
          }
        }
      } else {
        const runtimeArg = definePropsCall.getArguments()[0];
        if (runtimeArg && Node.isObjectLiteralExpression(runtimeArg)) {
          for (const prop of runtimeArg.getProperties()) {
            if (!Node.isPropertyAssignment(prop)) continue;
            const name = prop.getName().replace(/^['"]|['"]$/g, '');
            const init = prop.getInitializer();
            if (init && Node.isObjectLiteralExpression(init)) {
              const typeProp = init.getProperty('type');
              const reqProp = init.getProperty('required');
              const defProp = init.getProperty('default');
              const typeText =
                typeProp && Node.isPropertyAssignment(typeProp)
                  ? typeProp.getInitializer()?.getText().trim() ?? 'unknown'
                  : 'unknown';
              const required =
                reqProp && Node.isPropertyAssignment(reqProp)
                  ? reqProp.getInitializer()?.getText().trim() === 'true'
                  : false;
              const defaultValueText =
                defProp && Node.isPropertyAssignment(defProp)
                  ? defProp.getInitializer()?.getText().trim()
                  : undefined;
              props[name] = {
                typeText,
                required,
                ...(defaultValueText !== undefined ? { defaultValueText } : {}),
              };
            } else if (init) {
              props[name] = {
                typeText: init.getText().trim(),
                required: false,
              };
            }
          }
        } else if (runtimeArg && Node.isArrayLiteralExpression(runtimeArg)) {
          for (const elem of runtimeArg.getElements()) {
            if (Node.isStringLiteral(elem)) {
              props[elem.getLiteralValue()] = {
                typeText: 'unknown',
                required: false,
              };
            }
          }
        }
      }
    }

    return { props, slots: [...slots] };
  } finally {
    project.removeSourceFile(sf);
  }
}

function kebabToPascal(tag: string): string {
  return tag
    .split('-')
    .filter(Boolean)
    .map((part) => `${part[0]!.toUpperCase()}${part.slice(1)}`)
    .join('');
}

function scanVueTemplateUsages(
  sfcContent: string,
  entries: Record<string, ComponentManifestEntry>
): void {
  const rawTemplate = extractVueOuterTemplate(sfcContent);
  if (!rawTemplate) return;
  const templateBody = stripHtmlCommentsPreserveLines(rawTemplate);

  const tagRegex = /<([A-Za-z][A-Za-z0-9-]*)(\s+(?:"[^"]*"|'[^']*'|[^>"'/]|\/(?!>))*)?(\/?)>/g;
  let m: RegExpExecArray | null;
  while ((m = tagRegex.exec(templateBody)) !== null) {
    const rawTag = m[1]!;
    const compName = /^[A-Z]/.test(rawTag)
      ? rawTag
      : rawTag.includes('-')
        ? kebabToPascal(rawTag)
        : '';
    if (!compName) continue;

    const entry = entries[compName];
    if (!entry) continue;

    entry.usageCountInRepo += 1;
    const isSelfClosing = m[3] === '/';
    let rawSnippet = m[0];
    if (!isSelfClosing) {
      const closeTag = `</${rawTag}>`;
      const closeIdx = templateBody.indexOf(closeTag, m.index + m[0].length);
      if (closeIdx !== -1 && closeIdx + closeTag.length - m.index < 240) {
        rawSnippet = templateBody.slice(m.index, closeIdx + closeTag.length);
      }
    }
    const snippet = rawSnippet.replace(/\s+/g, ' ').trim();
    if (
      snippet.length > 0 &&
      snippet.length < 240 &&
      entry.realWorldSnippets.length < 2 &&
      !entry.realWorldSnippets.includes(snippet)
    ) {
      entry.realWorldSnippets.push(snippet);
    }
  }
}

function filterTsGlobs(globs: readonly string[]): string[] {
  return globs
    .flatMap(expandBraces)
    .filter((p) => !p.toLowerCase().endsWith('.vue'));
}

export function harvestComponentManifest(
  options: AstHarvestOptions
): ComponentManifest {
  const absRoot = resolve(options.repoRoot);
  if (!existsSync(absRoot)) {
    throw new Error(`Repository root not found: ${absRoot}`);
  }

  const project = new Project({
    skipAddingFilesFromTsConfig: true,
    compilerOptions: {
      jsx: 4, // JsxEmit.ReactJSX
      allowJs: true,
      target: 99, // ESNext
    },
  });

  const componentGlobs = options.componentGlobs ?? ['src/components/**/*.{ts,tsx,vue}'];
  const pageGlobs = options.pageGlobs ?? ['src/pages/**/*.{ts,tsx,vue}'];

  const tsComponentGlobs = filterTsGlobs(componentGlobs);
  const componentFiles =
    tsComponentGlobs.length > 0
      ? project.addSourceFilesAtPaths(resolveGlobPatterns(absRoot, tsComponentGlobs))
      : [];

  const entries: Record<string, ComponentManifestEntry> = {};

  for (const sf of componentFiles) {
    const relPath = toPosixPath(relative(absRoot, sf.getFilePath())).replace(
      /\.(tsx|ts|jsx|js)$/,
      ''
    );
    const defaults = extractDefaultParamValues(sf);
    const exported = detectExportedComponents(sf);

    for (const comp of exported) {
      const { props, slots } = findPropsSpec(sf, comp.name, defaults);
      entries[comp.name] = {
        componentName: comp.name,
        importPath: relPath,
        exportKind: comp.exportKind,
        supportedDialects: [options.targetDialect],
        ...(comp.description ? { description: comp.description } : {}),
        props,
        slots,
        usageCountInRepo: 0,
        realWorldSnippets: [],
      };
    }
  }

  // Harvest Vue 3 SFC components (.vue) using <script setup> defineProps/withDefaults + <slot>
  const vueComponentFiles = collectMatchingVueFiles(absRoot, componentGlobs);
  const vueComponentSet = new Set(vueComponentFiles);
  for (const vuePath of vueComponentFiles) {
    const compName = basename(vuePath, '.vue');
    if (!/^[A-Z]/.test(compName) || entries[compName]) continue;
    const relPath = toPosixPath(relative(absRoot, vuePath));
    const sfcContent = readFileSync(vuePath, 'utf8');
    const { props, slots, description } = extractVueSfcComponentSpec(
      project,
      vuePath,
      sfcContent
    );
    entries[compName] = {
      componentName: compName,
      importPath: relPath,
      exportKind: 'default',
      supportedDialects: [options.targetDialect],
      ...(description ? { description } : {}),
      props,
      slots,
      usageCountInRepo: 0,
      realWorldSnippets: [],
    };
  }

  // Scan page files for real-world JSX & Vue template usage counts & concise Few-Shot snippets
  const tsPageGlobs = filterTsGlobs(pageGlobs);
  const pageFiles =
    tsPageGlobs.length > 0
      ? project.addSourceFilesAtPaths(resolveGlobPatterns(absRoot, tsPageGlobs))
      : [];
  const componentFilePaths = new Set(componentFiles.map((f) => f.getFilePath()));

  for (const sf of pageFiles) {
    if (componentFilePaths.has(sf.getFilePath())) continue;

    const jsxNodes = [
      ...sf.getDescendantsOfKind(SyntaxKind.JsxElement),
      ...sf.getDescendantsOfKind(SyntaxKind.JsxSelfClosingElement),
    ];

    for (const jsxNode of jsxNodes) {
      const tagName = Node.isJsxElement(jsxNode)
        ? jsxNode.getOpeningElement().getTagNameNode().getText()
        : jsxNode.getTagNameNode().getText();

      if (!/^[A-Z]/.test(tagName)) continue;

      const entry = entries[tagName];
      if (!entry) continue;

      entry.usageCountInRepo += 1;
      const snippet = jsxNode.getText().replace(/\s+/g, ' ').trim();
      if (
        snippet.length > 0 &&
        snippet.length < 240 &&
        entry.realWorldSnippets.length < 2 &&
        !entry.realWorldSnippets.includes(snippet)
      ) {
        entry.realWorldSnippets.push(snippet);
      }
    }
  }

  // Scan .vue pages and other .vue components for cross-component template usages
  const vuePageFiles = collectMatchingVueFiles(absRoot, pageGlobs);
  const scannedVueUsagePaths = new Set<string>();
  for (const vuePath of [...vuePageFiles, ...vueComponentFiles]) {
    if (scannedVueUsagePaths.has(vuePath)) continue;
    scannedVueUsagePaths.add(vuePath);
    const sfcContent = readFileSync(vuePath, 'utf8');
    // For component files, avoid counting self-recursive tag if any; still captures AppButton inside ServiceBar, etc.
    if (vueComponentSet.has(vuePath)) {
      const selfName = basename(vuePath, '.vue');
      const filteredEntries: Record<string, ComponentManifestEntry> = {};
      for (const [k, v] of Object.entries(entries)) {
        if (k !== selfName) filteredEntries[k] = v;
      }
      scanVueTemplateUsages(sfcContent, filteredEntries);
    } else {
      scanVueTemplateUsages(sfcContent, entries);
    }
  }

  return ComponentManifestSchema.parse({
    version: '1.0.0',
    generatedAtIso: new Date().toISOString(),
    entries,
  });
}
