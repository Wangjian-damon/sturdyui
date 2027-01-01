#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportProtocolJsonSchemas } from '@sturdyui/protocol';
import { runCli } from './cli';

export * from './check';
export * from './cli';
export * from './doctor';
export * from './mcp';
export * from './node-version';
export * from './pr-comment';
export * from './setup';
export * from './skill';
export * from './studio/session-store';

export function getSturdyUiCapabilitiesSummary() {
  return {
    name: 'sturdyui',
    version: '0.5.0',
    schemas: Object.keys(exportProtocolJsonSchemas()),
    mcpTools: [
      'sturdyui_audit_taro_static',
      'sturdyui_audit_motion_craft',
      'sturdyui_check',
      'sturdyui_compile_design_to_ir',
      'sturdyui_export_design_contracts',
      'sturdyui_harvest_project_profile',
      'sturdyui_generate_target_code',
      'sturdyui_verify_fast_loop',
      'sturdyui_generate_signoff_board',
      'sturdyui_format_handoff_brief',
      'sturdyui_compare_choreography_parity',
      'sturdyui_open_studio',
    ],
    mcpPrompts: [
      'build_from_webpage',
      'build_from_screenshot',
      'build_from_figma',
      'build_from_idea',
    ],
    cliCommands: [
      'setup',
      'check',
      'doctor',
      'init-skill',
      'ingest',
      'compile',
      'profile',
      'verify-fast',
      'audit-taro',
      'audit-motion',
      'export-contracts',
      'parity',
      'probe-host',
      'brief',
      'signoff',
      'mcp',
    ],
  };
}

function isExecutedDirectly(): boolean {
  if (typeof process.argv[1] !== 'string' || process.argv[1].length === 0) {
    return false;
  }
  try {
    return (
      realpathSync(resolve(process.argv[1])) ===
      realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  }
}

if (isExecutedDirectly()) {
  runCli(process.argv.slice(2)).then((res) => {
    if (res.stdout) process.stdout.write(`${res.stdout}\n`);
    if (res.stderr) process.stderr.write(`${res.stderr}\n`);
    if (res.exitCode !== 0) process.exit(res.exitCode);
  });
}
