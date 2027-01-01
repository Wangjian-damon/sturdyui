import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BUILTIN_AESTHETIC_PACK_IDS,
  composeAestheticProfile,
  getBuiltinAestheticPack,
  listBuiltinAestheticPacks,
  loadAestheticPackFile,
  parseDesignMarkdown,
  renderDesignMarkdown,
  resolveAestheticPackInput,
  synthesizeDesignContract,
} from '../src/index';

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('v0.5 Customizable 6-axis Aesthetic Packs & DESIGN.md round-trip', () => {
  it('provides 6 distinct built-in aesthetic packs and supports single-axis mix-and-match overrides', () => {
    const packs = listBuiltinAestheticPacks();
    expect(packs.map((p) => p.id)).toEqual([...BUILTIN_AESTHETIC_PACK_IDS]);
    expect(packs).toHaveLength(6);

    const brutalist = getBuiltinAestheticPack('brutalist-studio');
    expect(brutalist.profile.geometryGrammar).toBe('sharp-swiss');
    expect(brutalist.profile.maxRadiusPt).toBe(2);

    // Mix linear-monochrome surface with Swiss sharp geometry and editorial density
    const mixed = composeAestheticProfile({
      presetId: 'linear-monochrome',
      overrides: {
        density: 'editorial',
        geometryGrammar: 'sharp-swiss',
        maxRadiusPt: 2,
        minDisplayToBodyRatio: 2.35,
      },
    });
    expect(mixed.presetId).toBe('linear-monochrome+custom');
    expect(mixed.surfaceCraft).toBe('hairline-precision');
    expect(mixed.density).toBe('editorial');
    expect(mixed.geometryGrammar).toBe('sharp-swiss');
    expect(mixed.maxRadiusPt).toBe(2);
    expect(mixed.minDisplayToBodyRatio).toBe(2.35);
  });

  it('loads custom user AestheticPack JSON files and round-trips all 6 axes losslessly through DESIGN.md', () => {
    const dir = createTempDir('sturdyui-aesthetic-pack-');
    const customPackPath = join(dir, 'studio-taste.json');
    writeFileSync(
      customPackPath,
      JSON.stringify(
        {
          schemaVersion: '1.0',
          id: 'acme-precision',
          name: 'Acme Monochrome Studio',
          surfacePolarity: 'dark',
          accentHex: '#F4F4F5',
          fontFamilies: {
            display: "'Geist', 'Inter', sans-serif",
            body: "'Inter', sans-serif",
            mono: "'JetBrains Mono', monospace",
          },
          profile: {
            presetId: 'acme-precision',
            density: 'airy',
            surfaceCraft: 'borderless-tonal',
            colorStrategy: 'monochrome-90-9-1',
            geometryGrammar: 'sharp-swiss',
            maxAccentAreaPct: 6,
            maxCardNestingDepth: 1,
            minDisplayToBodyRatio: 2.3,
            displayTrackingEm: -0.035,
            requireTabularNums: true,
            maxRadiusPt: 4,
            forbidUniformCardWall: true,
            bannedPatterns: ['emoji-as-ui-icon', 'gradient-glow-blobs'],
            notes: ['Keep primary hero purely typographic with hairline dividers.'],
          },
        },
        null,
        2
      ),
      'utf8'
    );

    const loaded = loadAestheticPackFile(customPackPath);
    expect(loaded.id).toBe('acme-precision');

    const contract = synthesizeDesignContract({
      projectName: 'AcmeStudio',
      targetPlatforms: ['h5-react'],
      aestheticPresetOrPath: customPackPath,
      aestheticOverrides: {
        maxAccentAreaPct: 5,
      },
    });
    expect(contract.surfacePolarity).toBe('dark');
    expect(contract.fontFamilies.display).toContain('Geist');
    expect(contract.aestheticProfile?.maxAccentAreaPct).toBe(5);
    expect(contract.aestheticProfile?.geometryGrammar).toBe('sharp-swiss');
    expect(contract.aestheticProfile?.maxRadiusPt).toBe(4);

    // Render to DESIGN.md and parse back -> must preserve all 6 axes losslessly
    const md = renderDesignMarkdown(contract);
    expect(md).toContain('## 7. Aesthetic Profile (Gate L1.6 Contract)');
    const reparsed = parseDesignMarkdown(md, join(dir, 'DESIGN.md'));
    expect(reparsed.aestheticProfile).toEqual(contract.aestheticProfile);
  });

  it('hardens custom pack loading against traversal, symlinks, non-JSON, oversize, null bytes, and raw JSON leaks', () => {
    const workspace = createTempDir('sturdyui-pack-ws-');
    const outside = createTempDir('sturdyui-pack-out-');

    const validPackJson = JSON.stringify(getBuiltinAestheticPack('linear-monochrome'));
    const outsidePack = join(outside, 'secret-pack.json');
    writeFileSync(outsidePack, validPackJson, 'utf8');

    const insidePack = join(workspace, 'allowed.json');
    writeFileSync(insidePack, validPackJson, 'utf8');
    expect(loadAestheticPackFile('allowed.json', { baseDir: workspace }).id).toBe(
      'linear-monochrome'
    );

    // Path traversal outside baseDir blocked
    expect(() =>
      loadAestheticPackFile(outsidePack, { baseDir: workspace })
    ).toThrow(/outside the allowed workspace directory/i);

    // Symlink escape outside baseDir blocked
    const evilLink = join(workspace, 'escape.json');
    symlinkSync(outsidePack, evilLink);
    expect(() =>
      loadAestheticPackFile('escape.json', { baseDir: workspace })
    ).toThrow(/outside the allowed workspace directory/i);

    // Non-existent outside path blocked BEFORE existsSync (no existence oracle)
    expect(() =>
      loadAestheticPackFile(join(outside, 'does-not-exist.json'), {
        baseDir: workspace,
      })
    ).toThrow(/outside the allowed workspace directory/i);

    // Intra-workspace symlink from .json to non-.json (.env) rejected after realpathSync
    const envFile = join(workspace, '.env');
    writeFileSync(envFile, 'SECRET_KEY=topsecret\n', 'utf8');
    const sneakyLink = join(workspace, 'sneaky.json');
    symlinkSync(envFile, sneakyLink);
    expect(() =>
      loadAestheticPackFile('sneaky.json', { baseDir: workspace })
    ).toThrow(/\.json/i);

    // Non-.json file rejected
    const txtPath = join(workspace, 'notes.txt');
    writeFileSync(txtPath, validPackJson, 'utf8');
    expect(() => loadAestheticPackFile(txtPath)).toThrow(/\.json/i);

    // Directory with .json name rejected
    const dirJson = join(workspace, 'folder.json');
    mkdirSync(dirJson);
    expect(() => loadAestheticPackFile(dirJson)).toThrow(/regular \.json file/i);

    // Null-byte rejected
    expect(() => loadAestheticPackFile('allowed.json\0.txt')).toThrow(/Invalid/i);

    // Oversized JSON (> 256 KB) rejected
    const bigPath = join(workspace, 'huge.json');
    writeFileSync(bigPath, `{"pad":"${'a'.repeat(300 * 1024)}"}`, 'utf8');
    expect(() => loadAestheticPackFile(bigPath)).toThrow(/maximum size/i);

    // Malformed JSON throws sanitized error without leaking secret tokens in file contents
    const badJson = join(workspace, 'bad.json');
    writeFileSync(badJson, 'SUPER_SECRET_RAW_PAYLOAD_XYZ {{{', 'utf8');
    try {
      loadAestheticPackFile(badJson);
      expect.unreachable('Expected malformed JSON to throw');
    } catch (err) {
      const msg = (err as Error).message;
      expect(msg).toMatch(/Invalid JSON in aesthetic pack file/i);
      expect(msg).not.toContain('SUPER_SECRET_RAW_PAYLOAD_XYZ');
      expect(msg).not.toContain(workspace);
    }

    // Unknown preset lists valid built-in IDs
    expect(() => resolveAestheticPackInput('nonexistent-vibe')).toThrow(
      /linear-monochrome/
    );
  });

  it('aligns dark explicit pack polarity with light brief and parses case-insensitive DESIGN.md booleans', () => {
    const contract = synthesizeDesignContract({
      projectName: 'DarkFromLightBrief',
      targetPlatforms: ['h5-react'],
      brief: 'calm warm light editorial journaling notebook',
      aestheticPresetOrPath: 'linear-monochrome',
    });
    expect(contract.surfacePolarity).toBe('dark');
    const bgToken = contract.colorTokens.find((t) =>
      /bg|canvas|page/i.test(t.role)
    );
    expect(bgToken?.hex).toMatch(/^#0|^#1/i);

    const md = renderDesignMarkdown(contract)
      .replace('`true`', '`True`')
      .replace('`false`', '`FALSE`');
    const reparsed = parseDesignMarkdown(md, '/tmp/DESIGN.md');
    expect(reparsed.aestheticProfile?.requireTabularNums).toBe(true);
    expect(reparsed.aestheticProfile?.forbidUniformCardWall).toBe(false);

    // Opposite-polarity moodboardSeed + explicit dark pack must preserve dark canvas/card/ink tokens
    const darkFromLightMoodboard = synthesizeDesignContract({
      projectName: 'DarkOverridesLightMoodboard',
      targetPlatforms: ['h5-react'],
      aestheticPresetOrPath: 'linear-monochrome',
      moodboardSeed: {
        sourceImagePath: '/tmp/light-ref.png',
        surfacePolarity: 'light',
        suggestedCanvasHex: '#F6F7FB',
        suggestedCardHex: '#FFFFFF',
        suggestedInkHex: '#111215',
        suggestedAccentHex: '#2563EB',
        extractedPaletteHexes: ['#F6F7FB', '#FFFFFF', '#2563EB'],
        colorfulnessScore: 0.35,
        recommendedArchetype: 'apple-tactile',
        recommendedMotionPreset: 'apple',
      },
    });
    expect(darkFromLightMoodboard.surfacePolarity).toBe('dark');
    const mbBg = darkFromLightMoodboard.colorTokens.find((t) =>
      /bg|canvas|page/i.test(t.role)
    );
    const mbCard = darkFromLightMoodboard.colorTokens.find((t) =>
      /card|surface/i.test(t.role)
    );
    expect(mbBg?.hex).not.toBe('#F6F7FB');
    expect(mbCard?.hex).not.toBe('#FFFFFF');
  });
});
