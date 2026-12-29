import { describe, expect, it } from 'vitest';
import type { LinkedInProfile } from '../schemas/profile.schema';
import { buildRecruiterBrief, computeHeroProofMetrics } from './recruiter-brief';

const baseProfile: LinkedInProfile = {
  _meta: {
    source: 'linkedin-export',
    syncedAt: '2026-03-16T21:23:05.107Z',
    profileId: 'grodriguez1992',
  },
  firstName: 'Gaspar',
  lastName: 'Rodríguez Valero',
  fullName: 'Gaspar Rodríguez Valero',
  headline: 'Front End Architect · Angular & AI Systems',
  valueProposition:
    'Designing scalable Angular platforms, Nx monorepos, and AI-assisted engineering workflows.',
  locationDisplay: 'Alicante, Spain · CET · Remote',
  email: null,
  linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
  vanityName: 'grodriguez1992',
  profilePictureUrl: null,
  location: {
    city: 'Alicante',
    country: 'Spain',
    countryCode: 'ES',
  },
  summary: 'Front End Architect leading scalable Angular platforms.',
  industry: 'Software',
  featuredSkills: ['Architectural Design', 'Angular', 'TypeScript', 'Nx monorepo', 'AI'],
  experience: [
    {
      id: 'exp-001',
      title: 'Front End Architect',
      company: 'knowmad mood',
      companyLogoUrl: null,
      location: 'Spain · Remote',
      employmentType: 'Full-time',
      startDate: '2022-07-01',
      endDate: null,
      isCurrent: true,
      description: null,
      skills: [],
    },
    {
      id: 'exp-006',
      title: 'Web Developer',
      company: 'Grupo Enfoca',
      companyLogoUrl: null,
      location: 'Alicante · On-site',
      employmentType: 'Internship',
      startDate: '2016-08-01',
      endDate: '2017-06-01',
      isCurrent: false,
      description: null,
      skills: [],
    },
  ],
  education: [],
  skills: [],
  certifications: [],
  projects: [
    {
      id: 'proj-001',
      name: 'Legacy Project',
      description: null,
      technologies: [],
      startDate: '2017-01-01',
      endDate: '2018-01-01',
      url: null,
      featured: false,
    },
    {
      id: 'proj-004',
      name: 'Angular-helpers',
      description: null,
      technologies: [],
      startDate: '2026-03-22',
      endDate: null,
      url: 'https://github.com/Gaspar1992/angular-helpers',
      featured: true,
    },
    {
      id: 'proj-005',
      name: 'Angular & Nx Platform',
      description: null,
      technologies: [],
      startDate: '2025-06-01',
      endDate: null,
      url: null,
      featured: true,
    },
    {
      id: 'proj-006',
      name: 'AI Systems & MCPs',
      description: null,
      technologies: [],
      startDate: '2025-01-01',
      endDate: null,
      url: null,
      featured: true,
    },
  ],
  languages: [],
  contactInfo: {
    email: null,
    website: null,
    github: 'https://github.com/Gaspar1992',
    twitter: null,
  },
  interests: [],
  honors: [],
};

describe('recruiter-brief utilities', () => {
  describe('computeHeroProofMetrics', () => {
    it('computes years of experience, architect start year, and featured productions from profile data', () => {
      const metrics = computeHeroProofMetrics(baseProfile, new Date('2026-06-15T00:00:00Z'));

      expect(metrics).toEqual([
        { id: 'experience-years', value: '10+', label: 'Years Experience' },
        { id: 'architect-since', value: '2022', label: 'Architect Since' },
        { id: 'featured-productions', value: '3', label: 'Featured Productions' },
      ]);
    });

    it('does not invent metrics when experience or featured projects are absent', () => {
      const emptyProfile: LinkedInProfile = {
        ...baseProfile,
        experience: [],
        projects: [],
      };
      expect(computeHeroProofMetrics(emptyProfile)).toEqual([]);
      expect(computeHeroProofMetrics(null)).toEqual([]);
    });

    it('omits architect-since metric if no experience title mentions architect', () => {
      const devOnlyProfile: LinkedInProfile = {
        ...baseProfile,
        experience: [baseProfile.experience[1]],
      };
      const metrics = computeHeroProofMetrics(devOnlyProfile, new Date('2026-06-15T00:00:00Z'));
      expect(metrics.map((m) => m.id)).toEqual(['experience-years', 'featured-productions']);
    });
  });

  describe('buildRecruiterBrief', () => {
    it('formats a structured plain-text summary with name, headline, location, skills, and verified links', () => {
      const brief = buildRecruiterBrief(baseProfile);

      expect(brief).toContain(
        'Gaspar Rodríguez Valero — Front End Architect · Angular & AI Systems'
      );
      expect(brief).toContain('Location: Alicante, Spain · CET · Remote');
      expect(brief).toContain(
        'Key Skills: Architectural Design, Angular, TypeScript, Nx monorepo, AI'
      );
      expect(brief).toContain('LinkedIn: https://linkedin.com/in/grodriguez1992');
      expect(brief).toContain('GitHub: https://github.com/Gaspar1992');
      expect(brief).toContain('Portfolio: https://gaspar1992.github.io/portfolio/');
      expect(brief).toContain(
        'CV (PDF): https://gaspar1992.github.io/portfolio/cv-gaspar-rodriguez.pdf'
      );
    });

    it('filters out unsafe non-HTTP(S) links', () => {
      const poisonedProfile: LinkedInProfile = {
        ...baseProfile,
        linkedInUrl: 'javascript:alert(1)',
        contactInfo: {
          ...baseProfile.contactInfo,
          github: 'data:text/plain,bad',
          website: 'file:///etc/passwd',
        },
      };

      const brief = buildRecruiterBrief(poisonedProfile);
      expect(brief).not.toContain('javascript:');
      expect(brief).not.toContain('data:');
      expect(brief).not.toContain('file:///');
    });

    it('returns empty string for null profile', () => {
      expect(buildRecruiterBrief(null)).toBe('');
    });

    it('matches Spanish "Arquitecto Front End" title without matching "Arquitectura" and localizes proof metrics and recruiter brief', () => {
      const esProfile: LinkedInProfile = {
        ...baseProfile,
        headline: 'Arquitecto Front End · Angular y Sistemas de IA',
        experience: [
          {
            ...baseProfile.experience[0],
            title: 'Arquitecto Front End',
            startDate: '2022-07-01',
          },
          {
            ...baseProfile.experience[0],
            company: 'Accenture España',
            title: 'Analista de Arquitectura de Negocio e Integración',
            startDate: '2020-12-01',
            endDate: '2021-11-01',
            isCurrent: false,
          },
          ...baseProfile.experience.slice(1),
        ],
      };

      const metrics = computeHeroProofMetrics(esProfile, new Date('2026-06-15T00:00:00Z'), 'es');
      expect(metrics).toEqual([
        { id: 'experience-years', value: '10+', label: 'Años de experiencia' },
        { id: 'architect-since', value: '2022', label: 'Arquitecto desde' },
        { id: 'featured-productions', value: '3', label: 'Proyectos destacados' },
      ]);

      const brief = buildRecruiterBrief(esProfile, 'es');
      expect(brief).toContain('Ubicación: Alicante, Spain · CET · Remote');
      expect(brief).toContain(
        'Habilidades clave: Diseño Arquitectónico, Angular, TypeScript, Monorrepo Nx, IA'
      );
      expect(brief).toContain('Portfolio: https://gaspar1992.github.io/portfolio/?lang=es');
      expect(brief).toContain(
        'CV (PDF): https://gaspar1992.github.io/portfolio/cv-gaspar-rodriguez-es.pdf'
      );
    });

    it('produces identical proof metrics and recruiter brief from ProfileShell without scanning experience or projects', () => {
      const shell = {
        firstName: baseProfile.firstName,
        lastName: baseProfile.lastName,
        fullName: baseProfile.fullName,
        headline: baseProfile.headline,
        valueProposition: baseProfile.valueProposition ?? null,
        locationDisplay: baseProfile.locationDisplay ?? null,
        location: baseProfile.location,
        linkedInUrl: baseProfile.linkedInUrl,
        featuredSkills: baseProfile.featuredSkills ?? [],
        contactInfo: baseProfile.contactInfo,
        careerStartYear: 2016,
        architectSince: 2022,
        featuredProjectsCount: 3,
      };

      const refDate = new Date('2026-06-15T00:00:00Z');
      expect(computeHeroProofMetrics(shell, refDate, 'en')).toEqual(
        computeHeroProofMetrics(baseProfile, refDate, 'en')
      );
      expect(computeHeroProofMetrics(shell, refDate, 'es')).toEqual(
        computeHeroProofMetrics(baseProfile, refDate, 'es')
      );
      expect(buildRecruiterBrief(shell, 'en')).toBe(buildRecruiterBrief(baseProfile, 'en'));
      expect(buildRecruiterBrief(shell, 'es')).toBe(buildRecruiterBrief(baseProfile, 'es'));

      const emptyShell = {
        ...shell,
        careerStartYear: null,
        architectSince: null,
        featuredProjectsCount: 0,
      };
      expect(computeHeroProofMetrics(emptyShell, refDate, 'en')).toEqual([]);
    });

    it('appends active project, layer, and ADR context when inquiryContext is provided', () => {
      const inquiryContext = {
        projectId: 'proj-004',
        projectSlug: 'angular-helpers',
        projectName: 'Angular-helpers',
        projectCategory: 'Open Source',
        layerId: 'ah-layer-2',
        layerCode: 'L2',
        layerTitle: 'Web Worker Sandbox',
        adrId: 'ah-adr-02',
        adrCode: 'ADR-02',
        adrTitle: 'Web Worker ReDoS Sandbox',
        briefText:
          'Dispatch untrusted regex evaluations to a dedicated Web Worker with a strict timeout watchdog.',
      };

      const enBrief = buildRecruiterBrief(baseProfile, 'en', inquiryContext);
      expect(enBrief).toContain(
        'Gaspar Rodríguez Valero — Front End Architect · Angular & AI Systems'
      );
      expect(enBrief).toContain('Architecture Inquiry: Angular-helpers (Open Source)');
      expect(enBrief).toContain('Layer: L2 — Web Worker Sandbox');
      expect(enBrief).toContain('Decision: ADR-02: Web Worker ReDoS Sandbox');
      expect(enBrief).toContain('Context: Dispatch untrusted regex evaluations');

      const esBrief = buildRecruiterBrief(baseProfile, 'es', inquiryContext);
      expect(esBrief).toContain('Consulta de Arquitectura: Angular-helpers (Open Source)');
      expect(esBrief).toContain('Capa: L2 — Web Worker Sandbox');
      expect(esBrief).toContain('Decisión: ADR-02: Web Worker ReDoS Sandbox');
      expect(esBrief).toContain('Contexto: Dispatch untrusted regex evaluations');
    });
  });
});
