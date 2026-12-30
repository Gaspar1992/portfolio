import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildLlmsTxt, DEFAULT_LLMS_PATHS, generateLlmsTxt } from './generate-llms-txt.mjs';

describe('generate-llms-txt', () => {
  const sampleProfile = JSON.parse(readFileSync(DEFAULT_LLMS_PATHS.profile, 'utf8'));

  it('keeps committed public/llms.txt in sync with profile data', () => {
    const check = generateLlmsTxt({ check: true });
    expect(check.ok).toBe(true);
    expect(check.error).toBeNull();
  });

  it('renders profile identity, CV links, skills, experience, projects, and WebMCP tools', () => {
    const output = buildLlmsTxt(sampleProfile, {
      cvManifest: {
        output: 'public/cv-gaspar-rodriguez.pdf',
        outputEs: 'public/cv-gaspar-rodriguez-es.pdf',
      },
    });

    expect(output).toContain(`# ${sampleProfile.fullName}`);
    expect(output).toContain(sampleProfile.headline);
    expect(output).toContain(sampleProfile.linkedInUrl);
    expect(output).toContain('cv-gaspar-rodriguez.pdf');
    expect(output).toContain('cv-gaspar-rodriguez-es.pdf');
    expect(output).toContain('## Core Skills');
    expect(output).toContain('## Experience');
    expect(output).toContain('## Featured Projects');
    expect(output).toContain('## Browser Agents (WebMCP)');
    expect(output).toContain('`get_profile_summary`');
    expect(output).toContain('`get_experience`');
    expect(output).toContain('`get_skills`');
    expect(output).toContain('`get_contact_channels`');
    expect(output).toContain('`prepare_contact_inquiry`');
  });

  it('emits canonical #projects/<slug> deep-links and never emits legacy #projects?project= links', () => {
    const output = buildLlmsTxt(sampleProfile, {
      cvManifest: {
        output: 'public/cv-gaspar-rodriguez.pdf',
        outputEs: 'public/cv-gaspar-rodriguez-es.pdf',
      },
    });

    expect(output).toContain(
      'Details: https://gaspar1992.github.io/portfolio/#projects/angular-helpers'
    );
    expect(output).toContain(
      'Details: https://gaspar1992.github.io/portfolio/#projects/angular-nx-platform'
    );
    expect(output).toContain(
      'Details: https://gaspar1992.github.io/portfolio/#projects/ai-systems-mcps'
    );
    expect(output).not.toContain('#projects?project=');
  });

  it('documents privacy fallback when email is null and renders mailto when provided', () => {
    const withoutEmail = buildLlmsTxt({
      ...sampleProfile,
      email: null,
      contactInfo: { ...sampleProfile.contactInfo, email: null },
    });
    expect(withoutEmail).toContain('Not published directly for privacy');
    expect(withoutEmail).toContain('#contact');
    expect(withoutEmail).not.toContain('- Email: mailto:');

    const withEmail = buildLlmsTxt({
      ...sampleProfile,
      email: 'hello@example.com',
      contactInfo: { ...sampleProfile.contactInfo, email: 'hello@example.com' },
    });
    expect(withEmail).toContain('mailto:hello@example.com');
    expect(withEmail).not.toContain('Not published directly for privacy');
  });

  it('rejects mailto header injection, traversal manifest paths, unsafe URLs, and strips BiDi/control chars', () => {
    const output = buildLlmsTxt(
      {
        ...sampleProfile,
        summary: 'Clean\u202E\u0007\u{E0001}summary',
        linkedInUrl: 'javascript:alert(1)',
        email: 'user@example.com?bcc=attacker@evil.tld',
        contactInfo: {
          ...sampleProfile.contactInfo,
          email: 'user@example.com?bcc=attacker@evil.tld',
          github: 'javascript:alert(2)',
        },
        projects: [
          {
            ...sampleProfile.projects[0],
            url: 'javascript:alert(3)',
          },
        ],
      },
      {
        cvManifest: {
          output: '../../evil.pdf',
          outputEs: 'valid.pdf) [injected](https://evil.tld',
        },
      }
    );

    expect(output).toContain('Clean summary');
    expect(output).not.toContain('\u202E');
    expect(output).not.toContain('\u0007');
    expect(output).not.toContain('javascript:');
    expect(output).not.toContain('attacker@evil.tld');
    expect(output).not.toContain('../../evil.pdf');
    expect(output).not.toContain('https://evil.tld');
    expect(output).toContain('cv-gaspar-rodriguez.pdf');
    expect(output).toContain('cv-gaspar-rodriguez-es.pdf');
  });

  it('returns an actionable error instead of throwing ENOENT when profile JSON is missing', () => {
    const result = generateLlmsTxt({
      paths: {
        profile: join(tmpdir(), 'nonexistent-profile-llms-test.json'),
        cvManifest: DEFAULT_LLMS_PATHS.cvManifest,
        output: join(tmpdir(), 'nonexistent-llms.txt'),
      },
      check: true,
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain('build:profile');
  });

  it('writes output and validates freshness in check mode', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'generate-llms-txt-'));
    try {
      const paths = {
        profile: join(tempDir, 'profile.generated.json'),
        cvManifest: join(tempDir, 'cv-manifest.json'),
        output: join(tempDir, 'llms.txt'),
      };

      writeFileSync(paths.profile, JSON.stringify(sampleProfile, null, 2), 'utf8');
      writeFileSync(
        paths.cvManifest,
        JSON.stringify({
          output: 'public/cv-gaspar-rodriguez.pdf',
          outputEs: 'public/cv-gaspar-rodriguez-es.pdf',
        }),
        'utf8'
      );

      const missingCheck = generateLlmsTxt({ paths, check: true });
      expect(missingCheck.ok).toBe(false);
      expect(missingCheck.error).toContain('Missing');

      const generated = generateLlmsTxt({ paths, check: false });
      expect(generated.ok).toBe(true);

      const syncedCheck = generateLlmsTxt({ paths, check: true });
      expect(syncedCheck.ok).toBe(true);

      writeFileSync(paths.output, '# Stale content\n', 'utf8');
      const staleCheck = generateLlmsTxt({ paths, check: true });
      expect(staleCheck.ok).toBe(false);
      expect(staleCheck.error).toContain('out of sync');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
