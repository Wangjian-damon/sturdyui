import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import { extractMoodboardVisualSeed } from '../src/moodboard';

const tempDirs: string[] = [];
function makeTmpDir(): string {
  const d = mkdtempSync(join(tmpdir(), 'sturdyui-moodboard-'));
  tempDirs.push(d);
  return d;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('@sturdyui/ingestors extractMoodboardVisualSeed (Mode 3)', () => {
  it('extracts light polarity, periwinkle/amber chromatic accents, and apple-tactile recommendation from an expressive light moodboard', async () => {
    const dir = makeTmpDir();
    const imgPath = join(dir, 'light-expressive.png');

    // Synthesize a 160x160 moodboard PNG: light #F6F7FB canvas + periwinkle #AEB9FF hero + warm amber #EE9F42 card
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160">
      <rect width="160" height="160" fill="#F6F7FB"/>
      <rect x="12" y="16" width="136" height="58" rx="14" fill="#AEB9FF"/>
      <rect x="12" y="88" width="64" height="56" rx="12" fill="#EE9F42"/>
      <rect x="84" y="88" width="64" height="56" rx="12" fill="#111215"/>
    </svg>`;
    await sharp(Buffer.from(svg)).png().toFile(imgPath);

    const seed = await extractMoodboardVisualSeed(imgPath);
    expect(seed.surfacePolarity).toBe('light');
    expect(seed.suggestedCardHex).toBe('#FFFFFF');
    expect(seed.suggestedInkHex).toBe('#111215');
    expect(seed.colorfulnessScore).toBeGreaterThan(0.25);
    expect(seed.recommendedArchetype).toBe('apple-tactile');
    expect(seed.recommendedMotionPreset).toBe('apple');
    expect(seed.suggestedSecondaryAccentHex).toBeDefined();
    expect(seed.extractedPaletteHexes.length).toBeGreaterThanOrEqual(3);
  });

  it('extracts dark polarity and linear-craft recommendation from a dark productivity moodboard', async () => {
    const dir = makeTmpDir();
    const imgPath = join(dir, 'dark-linear.png');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160">
      <rect width="160" height="160" fill="#0B0D12"/>
      <rect x="14" y="14" width="132" height="60" rx="8" fill="#161B26"/>
      <rect x="14" y="88" width="84" height="36" rx="8" fill="#3B82F6"/>
    </svg>`;
    await sharp(Buffer.from(svg)).png().toFile(imgPath);

    const seed = await extractMoodboardVisualSeed(imgPath);
    expect(seed.surfacePolarity).toBe('dark');
    expect(seed.suggestedInkHex).toBe('#F3F4F6');
    expect(seed.recommendedArchetype).toBe('linear-craft');
    expect(seed.recommendedMotionPreset).toBe('linear');
  });

  it('rejects missing moodboard image paths clearly', async () => {
    await expect(
      extractMoodboardVisualSeed('/nonexistent/sturdyui-missing-moodboard.png')
    ).rejects.toThrow(/Moodboard image not found/);
  });
});
