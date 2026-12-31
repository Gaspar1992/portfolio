import { describe, expect, it } from 'vitest';
import {
  buildProjectDeepLink,
  resolveProjectSlug,
  resolveProjectUrl,
  slugifyHashSegment,
} from './project-deep-link.mjs';

describe('project-deep-link utilities', () => {
  describe('slugifyHashSegment', () => {
    it('normalizes diacritics, punctuation, and whitespace into kebab-case', () => {
      expect(slugifyHashSegment('Angular & Nx Platform')).toBe('angular-nx-platform');
      expect(slugifyHashSegment('Plataforma Angular y Nx')).toBe('plataforma-angular-y-nx');
      expect(slugifyHashSegment('Sistemas de IA & MCPs — Español')).toBe(
        'sistemas-de-ia-mcps-espanol'
      );
      expect(slugifyHashSegment('')).toBe('');
    });
  });

  describe('resolveProjectSlug', () => {
    it('prefers explicit slug, then slugified name, then id', () => {
      expect(
        resolveProjectSlug({
          id: 'proj-005',
          name: 'Plataforma Angular y Nx',
          slug: 'Angular-Nx-Platform',
        })
      ).toBe('angular-nx-platform');

      expect(
        resolveProjectSlug({
          id: 'proj-006',
          name: 'AI Systems & MCPs',
          slug: null,
        })
      ).toBe('ai-systems-mcps');

      expect(
        resolveProjectSlug({
          id: 'PROJ-009',
          name: '   ',
          slug: '  ',
        })
      ).toBe('proj-009');

      expect(resolveProjectSlug(null)).toBe('');
    });
  });

  describe('buildProjectDeepLink', () => {
    const baseEn = 'https://gaspar1992.github.io/portfolio/';
    const baseEs = 'https://gaspar1992.github.io/portfolio/?lang=es';

    it('builds canonical EN and ES #projects/<slug> deep links', () => {
      const project = {
        id: 'proj-005',
        name: 'Angular & Nx Platform',
        slug: 'angular-nx-platform',
      };

      expect(buildProjectDeepLink(baseEn, project, 'en')).toBe(
        'https://gaspar1992.github.io/portfolio/#projects/angular-nx-platform'
      );
      expect(buildProjectDeepLink(baseEn, project, 'es')).toBe(
        'https://gaspar1992.github.io/portfolio/?lang=es#projects/angular-nx-platform'
      );
      expect(buildProjectDeepLink(baseEs, project, 'es')).toBe(
        'https://gaspar1992.github.io/portfolio/?lang=es#projects/angular-nx-platform'
      );
      expect(buildProjectDeepLink('https://gaspar1992.github.io/portfolio', project, 'en')).toBe(
        'https://gaspar1992.github.io/portfolio/#projects/angular-nx-platform'
      );
    });

    it('rejects unsafe base URLs or empty slugs', () => {
      expect(buildProjectDeepLink('javascript:alert(1)', 'angular-nx-platform')).toBeNull();
      expect(buildProjectDeepLink('data:text/html,bad', 'angular-nx-platform')).toBeNull();
      expect(buildProjectDeepLink(baseEn, '')).toBeNull();
      expect(buildProjectDeepLink(baseEn, { id: '', name: '', slug: '' })).toBeNull();
    });
  });

  describe('resolveProjectUrl', () => {
    const baseEn = 'https://gaspar1992.github.io/portfolio/';

    it('preserves safe external project.url and falls back to deep link when null or unsafe', () => {
      expect(
        resolveProjectUrl(
          {
            id: 'proj-004',
            name: 'Angular-helpers',
            slug: 'angular-helpers',
            url: 'https://github.com/Gaspar1992/angular-helpers',
          },
          baseEn,
          'en'
        )
      ).toBe('https://github.com/Gaspar1992/angular-helpers');

      expect(
        resolveProjectUrl(
          {
            id: 'proj-005',
            name: 'Angular & Nx Platform',
            slug: 'angular-nx-platform',
            url: null,
          },
          baseEn,
          'en'
        )
      ).toBe('https://gaspar1992.github.io/portfolio/#projects/angular-nx-platform');

      expect(
        resolveProjectUrl(
          {
            id: 'proj-006',
            name: 'Sistemas de IA y MCPs',
            slug: 'ai-systems-mcps',
            url: 'javascript:alert(1)',
          },
          baseEn,
          'es'
        )
      ).toBe('https://gaspar1992.github.io/portfolio/?lang=es#projects/ai-systems-mcps');
    });
  });
});
