import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MoodboardVisualSeed } from '@sturdyui/protocol';

const mockExtract = vi.hoisted(() => vi.fn());

vi.mock('../src/moodboard', async () => {
  const actual = await vi.importActual<typeof import('../src/moodboard')>('../src/moodboard');
  return {
    ...actual,
    extractMoodboardVisualSeed: mockExtract,
  };
});

import { compareChoreographyParity } from '../src/choreography-parity';

function makeSeed(sourcePath: string, withChoreo: boolean): MoodboardVisualSeed {
  return {
    sourceImagePath: sourcePath,
    surfacePolarity: 'light',
    suggestedCanvasHex: '#F9FAFB',
    suggestedCardHex: '#FFFFFF',
    suggestedAccentHex: '#059669',
    suggestedInkHex: '#111827',
    extractedPaletteHexes: ['#FFFFFF', '#111827', '#059669'],
    colorfulnessScore: 0.4,
    recommendedArchetype: 'apple-tactile',
    recommendedMotionPreset: 'standard',
    webpageLayoutDna: {
      viewportPt: { width: 1440, height: 900 },
      layoutArchetype: 'landing-sections',
      hasSidebar: false,
      hasTopNav: true,
      hasBottomTabBar: false,
      maxGridColumns: 2,
      surfaceStyle: 'crisp-borders',
      sectionSummary: ['Hero section'],
      ...(withChoreo
        ? {
            choreographyDna: {
              scrollHeightRatio: 3,
              stickyTracks: [],
              resourceFingerprint: {
                cssRegisteredProperties: [],
                springLinearCurves: [],
                keyframeNames: [],
                usesLightDark: false,
                usesCornerShapeSuperellipse: false,
                variableFontAxes: [],
                detectedEngines: ['vanilla-raf'],
                renderingPrimitives: [],
                fixedNavigationRails: [],
              },
              choreographySummary: ['Document scroll depth: 3x viewport height'],
            },
          }
        : {}),
    },
  };
}

const tempDirs: string[] = [];

afterEach(() => {
  mockExtract.mockReset();
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('compareChoreographyParity choreography extraction failure guard', () => {
  it('forces FAIL and caps overallCoverageScore when reference or target choreographyDna is missing', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sturdyui-parity-fallback-'));
    tempDirs.push(dir);
    const htmlPath = join(dir, 'page.html');
    writeFileSync(
      htmlPath,
      '<!doctype html><html><body style="margin:0;height:1800px;"><h1>Page</h1></body></html>',
      'utf8'
    );
    const pageUrl = pathToFileURL(htmlPath).href;

    // Case 1: Reference extraction dropped choreographyDna -> MUST FAIL (never silent PASS)
    mockExtract
      .mockResolvedValueOnce(makeSeed(pageUrl, false))
      .mockResolvedValueOnce(makeSeed(pageUrl, true));

    const refMissing = await compareChoreographyParity(pageUrl, pageUrl, {
      device: 'web',
      telemetryFrames: 24,
      includeFilmstrip: false,
    });
    expect(refMissing.status).toBe('FAIL');
    expect(refMissing.overallCoverageScore).toBeLessThanOrEqual(40);
    expect(refMissing.gaps).toContain(
      'Failed to extract scroll choreography DNA from reference webpage'
    );

    // Case 2: Target extraction dropped choreographyDna -> MUST FAIL
    mockExtract
      .mockResolvedValueOnce(makeSeed(pageUrl, true))
      .mockResolvedValueOnce(makeSeed(pageUrl, false));

    const targetMissing = await compareChoreographyParity(pageUrl, pageUrl, {
      device: 'web',
      telemetryFrames: 24,
      includeFilmstrip: false,
    });
    expect(targetMissing.status).toBe('FAIL');
    expect(targetMissing.overallCoverageScore).toBeLessThanOrEqual(40);
    expect(targetMissing.gaps).toContain(
      'Failed to extract scroll choreography DNA from target webpage'
    );

    // Case 3: Both reference and target extraction dropped choreographyDna -> MUST FAIL with both gaps
    mockExtract
      .mockResolvedValueOnce(makeSeed(pageUrl, false))
      .mockResolvedValueOnce(makeSeed(pageUrl, false));

    const bothMissing = await compareChoreographyParity(pageUrl, pageUrl, {
      device: 'web',
      telemetryFrames: 24,
      includeFilmstrip: false,
    });
    expect(bothMissing.status).toBe('FAIL');
    expect(bothMissing.overallCoverageScore).toBeLessThanOrEqual(40);
    expect(bothMissing.gaps).toEqual(
      expect.arrayContaining([
        'Failed to extract scroll choreography DNA from reference webpage',
        'Failed to extract scroll choreography DNA from target webpage',
      ])
    );
  });
});
