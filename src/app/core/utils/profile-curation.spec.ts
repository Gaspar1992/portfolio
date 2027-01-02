import { describe, expect, it } from 'vitest';
import {
  compareExpertSkills,
  compareHeadlinerSkills,
  formatSkillDisplayLabel,
  getAchievements,
  getFirstParagraph,
  getSkillPriority,
  isFeaturedProject,
  isGenericSkill,
  markHeadliners,
  normalizeSkillDisplayLabel,
  normalizeSkillName,
  resolveSkillEvidenceKeys,
  SKILL_TAXONOMY_ALIASES,
  type SkillScoreCandidate,
  sortSkillsByPriority,
} from './profile-curation.mjs';

const FIXTURE_EXPERIENCE_SKILLS = Object.freeze([
  'Design Patterns',
  'Front-End Development',
  'PrimeNG',
  'HTML',
  'Git',
  'Team Management',
  'Angular',
  'Jenkins',
  'Tailwind CSS',
  'Angular Material',
  'Webpack',
  'Mentoring',
  'Nx monorepo',
  'Architectural Design',
  'Formly',
  'JavaScript',
  'CSS',
  'TypeScript',
  'AI',
  'Esbuild',
  'Node.js',
  'RxJS',
]);

const FIXTURE_EXPERIENCE_DESCRIPTIONS = Object.freeze({
  singleAchievement:
    'Front-End Architecture Solutions\nAI configuration (skills, MCPs, Subagents, Context saving protocol,...)',
  multiAchievement: 'Front-End Architect\nWeb & Mobile Development\nNx Monorepo\nNGRX (REDUX)',
  twoLineRole: 'Angular 2+ Projects\nDevelopments with Nx Monorepo',
  hybridRole: 'Developing WebApps (Angular 2+)\nDeveloping MobileApps (Ionic and Cordova)',
  singleLineOnly: 'Zend PHP, JavaEE, Jquery, Git, GNU/Linux, Mongodb, SSI, MySQL y Prestashop',
});

describe('profile-curation', () => {
  describe('normalizeSkillName', () => {
    it('normalizes casing, whitespace, parenthetical aliases, and SKILL_ALIASES', () => {
      expect(normalizeSkillName('  Angular  ')).toBe('angular');
      expect(normalizeSkillName('Cascading Style Sheets (CSS)')).toBe('css');
      expect(normalizeSkillName('IA')).toBe('ai');
      expect(normalizeSkillName('AI')).toBe('ai');
      expect(normalizeSkillName('Front-end Engineering')).toBe('front-end development');
      expect(normalizeSkillName('Front-End Development')).toBe('front-end development');
      expect(normalizeSkillName('Nx monorepo')).toBe('nx monorepo');
      expect(normalizeSkillName('')).toBe('');
    });
  });

  describe('resolveSkillEvidenceKeys', () => {
    it('maps specific AI project tags to canonical ai key while preserving self key', () => {
      expect(SKILL_TAXONOMY_ALIASES['ai workflows']).toContain('ai');
      expect(resolveSkillEvidenceKeys('AI Workflows')).toEqual(['ai workflows', 'ai']);
      expect(resolveSkillEvidenceKeys('MCPs')).toEqual(['mcps', 'ai']);
      expect(resolveSkillEvidenceKeys('Subagents')).toEqual(['subagents', 'ai']);
      expect(resolveSkillEvidenceKeys('Custom Skills')).toEqual(['custom skills', 'ai']);
    });

    it('maps low-level archived project technologies to canonical Architectural Design and Design Patterns keys', () => {
      expect(SKILL_TAXONOMY_ALIASES['assembly language']).toContain('architectural design');
      expect(resolveSkillEvidenceKeys('Assembly language')).toEqual([
        'assembly language',
        'architectural design',
      ]);
      expect(resolveSkillEvidenceKeys('Ensamblador')).toEqual([
        'ensamblador',
        'architectural design',
      ]);
      expect(resolveSkillEvidenceKeys('Machine language')).toEqual([
        'machine language',
        'architectural design',
      ]);
      expect(resolveSkillEvidenceKeys('Lenguaje máquina')).toEqual([
        'lenguaje máquina',
        'architectural design',
      ]);
      expect(resolveSkillEvidenceKeys('C++')).toEqual([
        'c++',
        'design patterns',
        'architectural design',
      ]);
      expect(resolveSkillEvidenceKeys('OpenGL')).toEqual(['opengl', 'architectural design']);
      expect(resolveSkillEvidenceKeys('SFML')).toEqual(['sfml', 'design patterns']);
    });

    it('resolves Front-End Development and Front-end Engineering to the same canonical key without duplicates', () => {
      expect(resolveSkillEvidenceKeys('Front-End Development')).toEqual(['front-end development']);
      expect(resolveSkillEvidenceKeys('Front-end Engineering')).toEqual(['front-end development']);
    });

    it('returns single normalized key for standard skills and empty array for empty input', () => {
      expect(resolveSkillEvidenceKeys('Angular')).toEqual(['angular']);
      expect(resolveSkillEvidenceKeys('IA')).toEqual(['ai']);
      expect(resolveSkillEvidenceKeys('   ')).toEqual([]);
      expect(resolveSkillEvidenceKeys('')).toEqual([]);
    });
  });

  describe('normalizeSkillDisplayLabel', () => {
    it('maps Spanish, verbose CSS, and duplicate frontend labels to canonical English display labels', () => {
      expect(normalizeSkillDisplayLabel('IA')).toBe('AI');
      expect(normalizeSkillDisplayLabel('ia')).toBe('AI');
      expect(normalizeSkillDisplayLabel('AI')).toBe('AI');
      expect(normalizeSkillDisplayLabel('Cascading Style Sheets (CSS)')).toBe('CSS');
      expect(normalizeSkillDisplayLabel('Cascading Style Sheets')).toBe('CSS');
      expect(normalizeSkillDisplayLabel('Front-end Engineering')).toBe('Front-End Development');
      expect(normalizeSkillDisplayLabel('Front-End Development')).toBe('Front-End Development');
      expect(normalizeSkillDisplayLabel('  Angular  ')).toBe('Angular');
      expect(normalizeSkillDisplayLabel('')).toBe('');
    });
  });

  describe('formatSkillDisplayLabel', () => {
    it('returns canonical English display labels by default and when locale is en', () => {
      expect(formatSkillDisplayLabel('AI')).toBe('AI');
      expect(formatSkillDisplayLabel('IA', 'en')).toBe('AI');
      expect(formatSkillDisplayLabel('Architectural Design', 'en')).toBe('Architectural Design');
      expect(formatSkillDisplayLabel('Front-end Engineering', 'en')).toBe('Front-End Development');
      expect(formatSkillDisplayLabel('Cascading Style Sheets (CSS)', 'en')).toBe('CSS');
      expect(formatSkillDisplayLabel('Angular', 'en')).toBe('Angular');
      expect(formatSkillDisplayLabel('')).toBe('');
    });

    it('maps conceptual skills to Spanish display labels when locale is es while preserving proper technology names', () => {
      expect(formatSkillDisplayLabel('AI', 'es')).toBe('IA');
      expect(formatSkillDisplayLabel('Architectural Design', 'es')).toBe('Diseño Arquitectónico');
      expect(formatSkillDisplayLabel('Design Patterns', 'es')).toBe('Patrones de Diseño');
      expect(formatSkillDisplayLabel('Front-End Development', 'es')).toBe('Desarrollo Front-End');
      expect(formatSkillDisplayLabel('Front-end Engineering', 'es')).toBe('Desarrollo Front-End');
      expect(formatSkillDisplayLabel('Team Management', 'es')).toBe('Gestión de Equipos');
      expect(formatSkillDisplayLabel('Mentoring', 'es')).toBe('Mentoría');
      expect(formatSkillDisplayLabel('Browser APIs', 'es')).toBe('APIs del Navegador');
      expect(formatSkillDisplayLabel('Application Security', 'es')).toBe(
        'Seguridad de Aplicaciones'
      );
      expect(formatSkillDisplayLabel('Nx monorepo', 'es')).toBe('Monorrepo Nx');
      expect(formatSkillDisplayLabel('Nx Monorepo', 'es')).toBe('Monorrepo Nx');
      expect(formatSkillDisplayLabel('AI Workflows', 'es')).toBe('Flujos de IA');
      expect(formatSkillDisplayLabel('Subagents', 'es')).toBe('Subagentes');
      expect(formatSkillDisplayLabel('Custom Skills', 'es')).toBe('Skills Personalizadas');

      expect(formatSkillDisplayLabel('Angular', 'es')).toBe('Angular');
      expect(formatSkillDisplayLabel('TypeScript', 'es')).toBe('TypeScript');
      expect(formatSkillDisplayLabel('RxJS', 'es')).toBe('RxJS');
      expect(formatSkillDisplayLabel('Playwright', 'es')).toBe('Playwright');
      expect(formatSkillDisplayLabel('MCPs', 'es')).toBe('MCPs');
      expect(formatSkillDisplayLabel('Cascading Style Sheets (CSS)', 'es')).toBe('CSS');
    });
  });

  describe('isGenericSkill & getSkillPriority', () => {
    it('identifies generic LinkedIn tags excluded from the podium', () => {
      expect(isGenericSkill('Front-End Development')).toBe(true);
      expect(isGenericSkill('Front-end Engineering')).toBe(true);
      expect(isGenericSkill('HTML')).toBe(true);
      expect(isGenericSkill('CSS')).toBe(true);
      expect(isGenericSkill('Cascading Style Sheets (CSS)')).toBe(true);
      expect(isGenericSkill('Git')).toBe(true);

      expect(isGenericSkill('Angular')).toBe(false);
      expect(isGenericSkill('TypeScript')).toBe(false);
      expect(isGenericSkill('Nx monorepo')).toBe(false);
    });

    it('assigns higher priority weights to differentiating architecture skills', () => {
      expect(getSkillPriority('Angular')).toBeGreaterThan(getSkillPriority('TypeScript'));
      expect(getSkillPriority('TypeScript')).toBeGreaterThan(getSkillPriority('Nx monorepo'));
      expect(getSkillPriority('Nx monorepo')).toBeGreaterThan(
        getSkillPriority('Architectural Design')
      );
      expect(getSkillPriority('Architectural Design')).toBeGreaterThan(
        getSkillPriority('Design Patterns')
      );
      expect(getSkillPriority('Design Patterns')).toBeGreaterThan(getSkillPriority('AI'));
      expect(getSkillPriority('IA')).toBe(getSkillPriority('AI'));
      expect(getSkillPriority('AI')).toBeGreaterThan(getSkillPriority('JavaScript'));
      expect(getSkillPriority('JavaScript')).toBeGreaterThan(getSkillPriority('HTML'));
    });
  });

  describe('sortSkillsByPriority', () => {
    it('prioritizes Angular, TypeScript, Nx monorepo, Architectural Design, and Design Patterns for a senior role fixture', () => {
      const inputSkills = [...FIXTURE_EXPERIENCE_SKILLS];
      const originalSnapshot = [...inputSkills];
      const sorted = sortSkillsByPriority(inputSkills);

      expect(sorted.slice(0, 5)).toEqual([
        'Angular',
        'TypeScript',
        'Nx monorepo',
        'Architectural Design',
        'Design Patterns',
      ]);
      expect(sorted[5]).toBe('AI');
      expect(sorted.length).toBe(inputSkills.length);
      // Does not mutate input array
      expect(inputSkills).toEqual(originalSnapshot);
    });

    it('places generic tags after regular tags while preserving relative order among ties', () => {
      const sorted = sortSkillsByPriority(['HTML', 'PrimeNG', 'Git', 'Tailwind CSS', 'Angular']);
      expect(sorted).toEqual(['Angular', 'PrimeNG', 'Tailwind CSS', 'HTML', 'Git']);
    });
  });

  describe('markHeadliners & comparators', () => {
    it('excludes generic skills from LEADING ROLES and prioritizes Angular, TypeScript, Nx monorepo', () => {
      const candidates: SkillScoreCandidate[] = [
        {
          name: 'JavaScript',
          count: 6,
          totalYears: 10,
          lastYear: 2026,
          isCurrent: true,
          isExpert: true,
          isHeadliner: false,
        },
        {
          name: 'Front-End Development',
          count: 6,
          totalYears: 10,
          lastYear: 2026,
          isCurrent: true,
          isExpert: true,
          isHeadliner: false,
        },
        {
          name: 'Front-end Engineering',
          count: 6,
          totalYears: 10,
          lastYear: 2026,
          isCurrent: true,
          isExpert: true,
          isHeadliner: false,
        },
        {
          name: 'HTML',
          count: 6,
          totalYears: 10,
          lastYear: 2026,
          isCurrent: true,
          isExpert: true,
          isHeadliner: false,
        },
        {
          name: 'CSS',
          count: 6,
          totalYears: 10,
          lastYear: 2026,
          isCurrent: true,
          isExpert: true,
          isHeadliner: false,
        },
        {
          name: 'Git',
          count: 6,
          totalYears: 10,
          lastYear: 2026,
          isCurrent: true,
          isExpert: true,
          isHeadliner: false,
        },
        {
          name: 'TypeScript',
          count: 4,
          totalYears: 7,
          lastYear: 2026,
          isCurrent: true,
          isExpert: true,
          isHeadliner: false,
        },
        {
          name: 'Angular',
          count: 4,
          totalYears: 7,
          lastYear: 2026,
          isCurrent: true,
          isExpert: true,
          isHeadliner: false,
        },
        {
          name: 'Nx monorepo',
          count: 2,
          totalYears: 5,
          lastYear: 2026,
          isCurrent: true,
          isExpert: true,
          isHeadliner: false,
        },
        {
          name: 'Architectural Design',
          count: 2,
          totalYears: 5,
          lastYear: 2026,
          isCurrent: true,
          isExpert: true,
          isHeadliner: false,
        },
      ];

      const marked = markHeadliners(candidates);
      const headliners = marked
        .filter((s) => s.isHeadliner)
        .sort(compareHeadlinerSkills)
        .map((s) => s.name);

      expect(headliners).toEqual(['Angular', 'TypeScript', 'Nx monorepo']);

      const starring = marked
        .filter((s) => s.isExpert && !s.isHeadliner)
        .sort(compareExpertSkills)
        .map((s) => s.name);

      expect(starring[0]).toBe('Architectural Design');
      expect(starring[1]).toBe('JavaScript');
    });
  });

  describe('getFirstParagraph & getAchievements', () => {
    it('extracts summary and achievements from double-newline bullet descriptions', () => {
      const desc = 'Summary line.\n\n- Built architecture\n- Mentored team';
      expect(getFirstParagraph(desc)).toBe('Summary line.');
      expect(getAchievements(desc)).toEqual(['Built architecture', 'Mentored team']);
    });

    it('extracts single-newline achievements from frozen LinkedIn role description fixtures', () => {
      expect(getFirstParagraph(FIXTURE_EXPERIENCE_DESCRIPTIONS.singleAchievement)).toBe(
        'Front-End Architecture Solutions'
      );
      expect(getAchievements(FIXTURE_EXPERIENCE_DESCRIPTIONS.singleAchievement)).toEqual([
        'AI configuration (skills, MCPs, Subagents, Context saving protocol,...)',
      ]);

      expect(getFirstParagraph(FIXTURE_EXPERIENCE_DESCRIPTIONS.multiAchievement)).toBe(
        'Front-End Architect'
      );
      expect(getAchievements(FIXTURE_EXPERIENCE_DESCRIPTIONS.multiAchievement)).toEqual([
        'Web & Mobile Development',
        'Nx Monorepo',
        'NGRX (REDUX)',
      ]);

      expect(getFirstParagraph(FIXTURE_EXPERIENCE_DESCRIPTIONS.twoLineRole)).toBe(
        'Angular 2+ Projects'
      );
      expect(getAchievements(FIXTURE_EXPERIENCE_DESCRIPTIONS.twoLineRole)).toEqual([
        'Developments with Nx Monorepo',
      ]);

      expect(getFirstParagraph(FIXTURE_EXPERIENCE_DESCRIPTIONS.hybridRole)).toBe(
        'Developing WebApps (Angular 2+)'
      );
      expect(getAchievements(FIXTURE_EXPERIENCE_DESCRIPTIONS.hybridRole)).toEqual([
        'Developing MobileApps (Ionic and Cordova)',
      ]);

      expect(getAchievements(FIXTURE_EXPERIENCE_DESCRIPTIONS.singleLineOnly)).toEqual([]);
    });

    it('handles CRLF line endings and empty values safely', () => {
      expect(getFirstParagraph('Summary\r\n- Item A\r\n• Item B')).toBe('Summary');
      expect(getAchievements('Summary\r\n- Item A\r\n• Item B')).toEqual(['Item A', 'Item B']);
      expect(getFirstParagraph(null)).toBe('');
      expect(getAchievements(undefined)).toEqual([]);
    });
  });

  describe('isFeaturedProject', () => {
    it('returns true only when project.featured is strictly true', () => {
      expect(isFeaturedProject({ featured: true })).toBe(true);
      expect(isFeaturedProject({ featured: false })).toBe(false);
      expect(isFeaturedProject({ featured: undefined })).toBe(false);
      expect(isFeaturedProject({})).toBe(false);
      expect(isFeaturedProject({ featured: null })).toBe(false);
      expect(isFeaturedProject(null)).toBe(false);
      expect(isFeaturedProject(undefined)).toBe(false);
    });
  });
});
