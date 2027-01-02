import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  auditDeferredBundle,
  auditDeferredBundleStats,
  DEFERRED_ONLY_MODULES,
  KEYBOARD_SHORTCUTS_MODULE,
  SKILL_EVIDENCE_PANEL_MODULE,
  SKILLS_MODULE,
} from './audit-deferred-bundle.mjs';

function createCleanStats() {
  return {
    outputs: {
      'main-CLEAN123.js': {
        entryPoint: 'src/main.ts',
        bytes: 286900,
        inputs: {
          'src/main.ts': { bytesInOutput: 120 },
          'src/app/app.ts': { bytesInOutput: 6500 },
          'src/app/core/index.ts': { bytesInOutput: 50 },
          'src/app/layout/index.ts': { bytesInOutput: 30 },
        },
      },
      'chunk-KBSHORT1.js': {
        entryPoint: KEYBOARD_SHORTCUTS_MODULE,
        bytes: 12760,
        inputs: {
          [KEYBOARD_SHORTCUTS_MODULE]: { bytesInOutput: 12760 },
        },
      },
      'chunk-SKILLS1.js': {
        entryPoint: SKILLS_MODULE,
        bytes: 21600,
        inputs: {
          [SKILLS_MODULE]: { bytesInOutput: 21600 },
        },
      },
      'chunk-EVIDENCE1.js': {
        entryPoint: SKILL_EVIDENCE_PANEL_MODULE,
        bytes: 9400,
        inputs: {
          [SKILL_EVIDENCE_PANEL_MODULE]: { bytesInOutput: 9400 },
        },
      },
    },
  };
}

describe('audit-deferred-bundle', () => {
  it('passes when no deferred-only modules are in main and deferred components have dedicated lazy chunks', () => {
    const result = auditDeferredBundleStats(createCleanStats());

    expect(result.ok).toBe(true);
    expect(result.mainChunk).toBe('main-CLEAN123.js');
    expect(result.hoistedModules).toEqual([]);
    expect(result.keyboardShortcutsChunks).toEqual([{ chunk: 'chunk-KBSHORT1.js', bytes: 12760 }]);
    expect(result.skillEvidencePanelChunks).toEqual([{ chunk: 'chunk-EVIDENCE1.js', bytes: 9400 }]);
    expect(result.skillsChunk).toBe('chunk-SKILLS1.js');
    expect(result.skillEvidencePanelInSkillsChunk).toBeNull();
  });

  it('fails when any deferred-only module is hoisted into the main entry chunk', () => {
    const stats = createCleanStats();
    stats.outputs['main-CLEAN123.js'].inputs[DEFERRED_ONLY_MODULES[1]] = {
      bytesInOutput: 8046,
    };
    stats.outputs['main-CLEAN123.js'].inputs[DEFERRED_ONLY_MODULES[2]] = {
      bytesInOutput: 7954,
    };

    const result = auditDeferredBundleStats(stats);

    expect(result.ok).toBe(false);
    expect(result.hoistedModules).toEqual([
      { modulePath: DEFERRED_ONLY_MODULES[1], bytesInOutput: 8046 },
      { modulePath: DEFERRED_ONLY_MODULES[2], bytesInOutput: 7954 },
    ]);
  });

  it('fails if any of the seven WebMCP or recruiter brief modules returns to the main entry chunk', () => {
    const webMcpAndRecruiterModules = [
      'src/app/core/services/web-mcp.service.ts',
      'src/app/core/utils/contact-correspondence.ts',
      'src/app/core/utils/recruiter-brief.ts',
      'src/app/core/services/recruiter-brief.service.ts',
      'src/app/core/utils/skill-display-labels.mjs',
      'public/cv-manifest.json',
      'src/app/core/utils/url-validation.mjs',
    ];

    for (const modulePath of webMcpAndRecruiterModules) {
      expect(DEFERRED_ONLY_MODULES).toContain(modulePath);

      const stats = createCleanStats();
      stats.outputs['main-CLEAN123.js'].inputs[modulePath] = { bytesInOutput: 512 };

      const result = auditDeferredBundleStats(stats);
      expect(result.ok).toBe(false);
      expect(result.hoistedModules).toEqual([{ modulePath, bytesInOutput: 512 }]);
    }
  });

  it('fails when KeyboardShortcutsComponent has no dedicated lazy chunk', () => {
    const stats = createCleanStats();
    delete stats.outputs['chunk-KBSHORT1.js'];

    const result = auditDeferredBundleStats(stats);

    expect(result.ok).toBe(false);
    expect(result.keyboardShortcutsChunks).toEqual([]);
  });

  it('fails when SkillEvidencePanelComponent has no dedicated lazy chunk', () => {
    const stats = createCleanStats();
    delete stats.outputs['chunk-EVIDENCE1.js'];

    const result = auditDeferredBundleStats(stats);

    expect(result.ok).toBe(false);
    expect(result.skillEvidencePanelChunks).toEqual([]);
  });

  it('fails when SkillEvidencePanelComponent is bundled inside the SkillsComponent chunk', () => {
    const stats = createCleanStats();
    stats.outputs['chunk-SKILLS1.js'].inputs[SKILL_EVIDENCE_PANEL_MODULE] = {
      bytesInOutput: 9392,
    };

    const result = auditDeferredBundleStats(stats);

    expect(result.ok).toBe(false);
    expect(result.skillEvidencePanelInSkillsChunk).toEqual({
      chunk: 'chunk-SKILLS1.js',
      modulePath: SKILL_EVIDENCE_PANEL_MODULE,
      bytesInOutput: 9392,
    });
  });

  it('reads stats from disk and throws descriptive errors on violations', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'audit-deferred-bundle-'));
    try {
      const cleanPath = join(tempDir, 'clean-stats.json');
      writeFileSync(cleanPath, JSON.stringify(createCleanStats()), 'utf8');
      expect(auditDeferredBundle(cleanPath).ok).toBe(true);

      const badStats = createCleanStats();
      badStats.outputs['main-CLEAN123.js'].inputs[KEYBOARD_SHORTCUTS_MODULE] = {
        bytesInOutput: 12760,
      };
      delete badStats.outputs['chunk-KBSHORT1.js'];
      delete badStats.outputs['chunk-EVIDENCE1.js'];
      badStats.outputs['chunk-SKILLS1.js'].inputs[SKILL_EVIDENCE_PANEL_MODULE] = {
        bytesInOutput: 9392,
      };
      const badPath = join(tempDir, 'bad-stats.json');
      writeFileSync(badPath, JSON.stringify(badStats), 'utf8');

      expect(() => auditDeferredBundle(badPath)).toThrow(/Deferred-only modules hoisted/);
      expect(() => auditDeferredBundle(badPath)).toThrow(
        /Missing dedicated lazy chunk for .*keyboard-shortcuts/
      );
      expect(() => auditDeferredBundle(badPath)).toThrow(
        /Missing dedicated lazy chunk for .*skill-evidence-panel/
      );
      expect(() => auditDeferredBundle(badPath)).toThrow(/bundled inside SkillsComponent chunk/);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('throws when the stats file does not exist', () => {
    expect(() => auditDeferredBundle('/tmp/nonexistent-browser-stats-12345.json')).toThrow(
      /Bundle stats file not found/
    );
  });
});
