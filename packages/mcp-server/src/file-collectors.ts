import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { extname, relative, resolve } from 'node:path';
import type { MotionAuditFile, TaroAuditFile } from '@sturdyui/project-profiler';

const TARO_AUDIT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.vue',
  '.css',
  '.wxss',
  '.less',
  '.scss',
  '.sass',
]);

const MOTION_AUDIT_EXTENSIONS = new Set([
  ...TARO_AUDIT_EXTENSIONS,
  '.acss',
  '.html',
  '.htm',
]);

const DEFAULT_MAX_TARO_AUDIT_FILES = 500;
const DEFAULT_MAX_TARO_AUDIT_FILE_BYTES = 512 * 1024;

export interface CollectTaroAuditOptions {
  maxFiles?: number;
  maxFileBytes?: number;
}

export function collectTaroAuditFilesFromDir(
  dirPath: string,
  options: CollectTaroAuditOptions = {}
): TaroAuditFile[] {
  const rootAbs = resolve(dirPath);
  const maxFiles = options.maxFiles ?? DEFAULT_MAX_TARO_AUDIT_FILES;
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_TARO_AUDIT_FILE_BYTES;
  const collected: TaroAuditFile[] = [];

  const walk = (currentDir: string): void => {
    const entries = readdirSync(currentDir).sort();
    for (const name of entries) {
      if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) {
        continue;
      }
      const fullPath = resolve(currentDir, name);
      const st = lstatSync(fullPath);
      if (st.isSymbolicLink()) {
        continue;
      }
      if (st.isDirectory()) {
        walk(fullPath);
      } else if (st.isFile() && TARO_AUDIT_EXTENSIONS.has(extname(name).toLowerCase())) {
        if (st.size > maxFileBytes) {
          continue;
        }
        if (collected.length >= maxFiles) {
          throw new Error(
            `Taro static audit directory exceeds maxFiles limit (${maxFiles}). Pass a narrower component/page directory or explicit files[].`
          );
        }
        collected.push({
          relativePath: relative(rootAbs, fullPath).replace(/\\/g, '/'),
          content: readFileSync(fullPath, 'utf8'),
        });
      }
    }
  };

  walk(rootAbs);
  return collected;
}

export function collectMotionAuditFilesFromDir(
  dirPath: string,
  options: CollectTaroAuditOptions = {}
): MotionAuditFile[] {
  const rootAbs = resolve(dirPath);
  const maxFiles = options.maxFiles ?? DEFAULT_MAX_TARO_AUDIT_FILES;
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_TARO_AUDIT_FILE_BYTES;
  const collected: MotionAuditFile[] = [];

  const walk = (currentDir: string): void => {
    const entries = readdirSync(currentDir).sort();
    for (const name of entries) {
      if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) {
        continue;
      }
      const fullPath = resolve(currentDir, name);
      const st = lstatSync(fullPath);
      if (st.isSymbolicLink()) {
        continue;
      }
      if (st.isDirectory()) {
        walk(fullPath);
      } else if (st.isFile() && MOTION_AUDIT_EXTENSIONS.has(extname(name).toLowerCase())) {
        if (st.size > maxFileBytes) {
          continue;
        }
        if (collected.length >= maxFiles) {
          throw new Error(
            `Motion craft audit directory exceeds maxFiles limit (${maxFiles}). Pass a narrower component/page directory or explicit files[].`
          );
        }
        collected.push({
          relativePath: relative(rootAbs, fullPath).replace(/\\/g, '/'),
          content: readFileSync(fullPath, 'utf8'),
        });
      }
    }
  };

  walk(rootAbs);
  return collected;
}
