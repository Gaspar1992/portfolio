import { describe, expect, it } from 'vitest';
import type { LinkedInProfile, ProfileShell } from '../schemas/profile.schema';
import {
  buildRecruiterBrief,
  buildRecruiterBriefPreview,
  computeHeroProofMetrics,
  getRoleFocusOptions,
} from './recruiter-brief';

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
      expect(brief).toContain(
        'Angular-helpers: https://gaspar1992.github.io/portfolio/#projects/angular-helpers'
      );
      expect(brief).toContain(
        'Angular & Nx Platform: https://gaspar1992.github.io/portfolio/#projects/angular-nx-platform'
      );
      expect(brief).toContain(
        'AI Systems & MCPs: https://gaspar1992.github.io/portfolio/#projects/ai-systems-mcps'
      );
      expect(brief).not.toContain('Legacy Project');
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
      expect(brief).toContain('Portafolio: https://gaspar1992.github.io/portfolio/?lang=es');
      expect(brief).toContain(
        'CV (PDF): https://gaspar1992.github.io/portfolio/cv-gaspar-rodriguez-es.pdf'
      );
    });

    it('produces identical proof metrics from ProfileShell and keeps localized Portfolio link without inventing project slugs', () => {
      const shell: ProfileShell = {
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
        featuredProjects: ['Angular-helpers', 'Angular & Nx Platform', 'AI Systems & MCPs'],
        featuredProjectsCount: 3,
      };

      const refDate = new Date('2026-06-15T00:00:00Z');
      expect(computeHeroProofMetrics(shell, refDate, 'en')).toEqual(
        computeHeroProofMetrics(baseProfile, refDate, 'en')
      );
      expect(computeHeroProofMetrics(shell, refDate, 'es')).toEqual(
        computeHeroProofMetrics(baseProfile, refDate, 'es')
      );

      const shellEn = buildRecruiterBriefPreview(shell, 'en');
      const fullEn = buildRecruiterBriefPreview(baseProfile, 'en');
      expect(shellEn.headline).toBe(fullEn.headline);
      expect(shellEn.location).toBe(fullEn.location);
      expect(shellEn.focus).toBe(fullEn.focus);
      expect(shellEn.skills).toEqual(fullEn.skills);
      expect(shellEn.links.some((l) => l.id === 'portfolio')).toBe(true);
      expect(shellEn.links.some((l) => l.id.startsWith('project:'))).toBe(false);
      expect(shellEn.plainText).not.toContain('#projects/');

      const shellEs = buildRecruiterBriefPreview(shell, 'es');
      expect(shellEs.links.find((l) => l.id === 'portfolio')).toEqual({
        id: 'portfolio',
        label: 'Portafolio',
        url: 'https://gaspar1992.github.io/portfolio/?lang=es',
      });
      expect(shellEs.links.some((l) => l.id.startsWith('project:'))).toBe(false);
      expect(shellEs.plainText).not.toContain('#projects/');

      const emptyShell: ProfileShell = {
        ...shell,
        careerStartYear: null,
        architectSince: null,
        featuredProjects: [],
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

    it('tailors recruiter brief text by role focus in English and Spanish', () => {
      const feBrief = buildRecruiterBrief(baseProfile, 'en', null, 'frontend-architecture');
      const staffBrief = buildRecruiterBrief(baseProfile, 'en', null, 'staff-engineering');
      const aiBrief = buildRecruiterBrief(baseProfile, 'en', null, 'ai-mcp-systems');

      expect(feBrief).toContain('Focus:');
      expect(staffBrief).toContain('Focus:');
      expect(aiBrief).toContain('Focus:');
      expect(feBrief).not.toBe(staffBrief);
      expect(staffBrief).not.toBe(aiBrief);
      expect(aiBrief).toContain('Key Skills: AI,');

      const esFeBrief = buildRecruiterBrief(baseProfile, 'es', null, 'frontend-architecture');
      const esAiBrief = buildRecruiterBrief(baseProfile, 'es', null, 'ai-mcp-systems');
      expect(esAiBrief).not.toBe(esFeBrief);
      expect(esAiBrief).toContain('Habilidades clave: IA,');
    });

    it('derives Spanish featured project titles for staff-engineering and ai-mcp-systems from both LinkedInProfile and ProfileShell', () => {
      const esProfile: LinkedInProfile = {
        ...baseProfile,
        headline: 'Arquitecto Front End · Angular y Sistemas de IA',
        projects: [
          {
            ...baseProfile.projects[0],
            name: 'Proyecto Archivado',
            featured: false,
          },
          {
            ...baseProfile.projects[1],
            name: 'Angular-helpers',
            featured: true,
          },
          {
            ...baseProfile.projects[2],
            name: 'Plataforma Angular y Nx',
            featured: true,
          },
          {
            ...baseProfile.projects[3],
            name: 'Sistemas de IA y MCPs',
            featured: true,
          },
        ],
      };

      const esShell: ProfileShell = {
        firstName: esProfile.firstName,
        lastName: esProfile.lastName,
        fullName: esProfile.fullName,
        headline: esProfile.headline,
        valueProposition: esProfile.valueProposition ?? null,
        locationDisplay: esProfile.locationDisplay ?? null,
        location: esProfile.location,
        linkedInUrl: esProfile.linkedInUrl,
        featuredSkills: esProfile.featuredSkills ?? [],
        contactInfo: esProfile.contactInfo,
        careerStartYear: 2016,
        architectSince: 2022,
        featuredProjects: ['Angular-helpers', 'Plataforma Angular y Nx', 'Sistemas de IA y MCPs'],
        featuredProjectsCount: 3,
      };

      for (const source of [esProfile, esShell]) {
        const staffPreview = buildRecruiterBriefPreview(source, 'es', null, 'staff-engineering');
        expect(staffPreview.focus).toContain(
          'Destacados: Angular-helpers, Plataforma Angular y Nx, Sistemas de IA y MCPs.'
        );
        expect(staffPreview.plainText).not.toContain('Angular & Nx Platform');
        expect(staffPreview.plainText).not.toContain('AI Systems & MCPs');

        const aiPreview = buildRecruiterBriefPreview(source, 'es', null, 'ai-mcp-systems');
        expect(aiPreview.focus).toContain('Sistemas IA y MCP (Sistemas de IA y MCPs).');
        expect(aiPreview.plainText).not.toContain('AI Systems & MCPs');
      }
    });
  });

  describe('getRoleFocusOptions', () => {
    it('returns 3 localized role focus options in EN and ES', () => {
      const enOptions = getRoleFocusOptions('en');
      const esOptions = getRoleFocusOptions('es');

      expect(enOptions.map((option) => option.id)).toEqual([
        'frontend-architecture',
        'staff-engineering',
        'ai-mcp-systems',
      ]);
      expect(enOptions.map((option) => option.label)).toEqual([
        'Frontend Architecture',
        'Staff Engineering',
        'AI & MCP Systems',
      ]);
      expect(esOptions.map((option) => option.label)).toEqual([
        'Arquitectura Frontend',
        'Ingeniería Staff',
        'Sistemas IA y MCP',
      ]);
    });
  });

  describe('buildRecruiterBriefPreview', () => {
    it('returns an empty preview structure for null profile', () => {
      const preview = buildRecruiterBriefPreview(null);
      expect(preview.headline).toBe('');
      expect(preview.plainText).toBe('');
      expect(preview.skills).toEqual([]);
      expect(preview.links).toEqual([]);
      expect(preview.inquiry).toBeNull();
    });

    it('builds a structured preview model aligned with plainText and role focus', () => {
      const preview = buildRecruiterBriefPreview(baseProfile, 'en', null, 'ai-mcp-systems');
      expect(preview.headline).toContain('Gaspar Rodríguez Valero');
      expect(preview.roleFocus).toBe('ai-mcp-systems');
      expect(preview.roleFocusLabel).toBe('AI & MCP Systems');
      expect(preview.skills).toContain('AI');
      expect(preview.links.some((l) => l.url === baseProfile.linkedInUrl)).toBe(true);
      expect(preview.links.find((l) => l.id === 'portfolio')).toEqual({
        id: 'portfolio',
        label: 'Portfolio',
        url: 'https://gaspar1992.github.io/portfolio/?focus=ai-mcp-systems',
      });
      expect(
        preview.links.some(
          (l) => l.url === 'https://gaspar1992.github.io/portfolio/cv-gaspar-rodriguez.pdf'
        )
      ).toBe(true);
      expect(preview.plainText).toBe(
        buildRecruiterBrief(baseProfile, 'en', null, 'ai-mcp-systems')
      );

      const esPreview = buildRecruiterBriefPreview(baseProfile, 'es', null, 'ai-mcp-systems');
      expect(esPreview.links.find((l) => l.id === 'portfolio')).toEqual({
        id: 'portfolio',
        label: 'Portafolio',
        url: 'https://gaspar1992.github.io/portfolio/?lang=es&focus=ai-mcp-systems',
      });

      // Role-focused project deep links: ai-mcp-systems prioritizes AI Systems & MCPs first
      const aiProjectLinks = preview.links.filter((l) => l.id.startsWith('project:'));
      expect(aiProjectLinks.map((l) => l.id)).toEqual([
        'project:ai-systems-mcps',
        'project:angular-helpers',
        'project:angular-nx-platform',
      ]);
      expect(aiProjectLinks[0].url).toBe(
        'https://gaspar1992.github.io/portfolio/?focus=ai-mcp-systems#projects/ai-systems-mcps'
      );

      // staff-engineering prioritizes Angular & Nx Platform first
      const staffPreview = buildRecruiterBriefPreview(baseProfile, 'en', null, 'staff-engineering');
      const staffProjectLinks = staffPreview.links.filter((l) => l.id.startsWith('project:'));
      expect(staffProjectLinks.map((l) => l.id)).toEqual([
        'project:angular-nx-platform',
        'project:angular-helpers',
        'project:ai-systems-mcps',
      ]);
      expect(staffProjectLinks[0].url).toBe(
        'https://gaspar1992.github.io/portfolio/?focus=staff-engineering#projects/angular-nx-platform'
      );

      // ES preview preserves ?lang=es&focus=ai-mcp-systems#projects/<slug> on all project links
      const esProjectLinks = esPreview.links.filter((l) => l.id.startsWith('project:'));
      expect(esProjectLinks.map((l) => l.url)).toEqual([
        'https://gaspar1992.github.io/portfolio/?lang=es&focus=ai-mcp-systems#projects/ai-systems-mcps',
        'https://gaspar1992.github.io/portfolio/?lang=es&focus=ai-mcp-systems#projects/angular-helpers',
        'https://gaspar1992.github.io/portfolio/?lang=es&focus=ai-mcp-systems#projects/angular-nx-platform',
      ]);
    });

    it('includes active inquiryContext in both structured preview and plainText', () => {
      const inquiryContext = {
        projectId: 'proj-006',
        projectSlug: 'ai-systems-mcps',
        projectName: 'AI Systems & MCPs',
        projectCategory: 'AI Tooling',
        layerId: 'ai-layer-2',
        layerCode: 'L2',
        layerTitle: 'MCP Governance',
        adrId: 'ai-adr-02',
        adrCode: 'ADR-02',
        adrTitle: 'Scoped Tool Contracts',
        briefText: 'Enforce strict schema validation for MCP tool invocations.',
      };

      const preview = buildRecruiterBriefPreview(
        baseProfile,
        'en',
        inquiryContext,
        'staff-engineering'
      );
      expect(preview.inquiry?.heading).toBe('Architecture Inquiry: AI Systems & MCPs (AI Tooling)');
      expect(preview.inquiry?.layer).toBe('Layer: L2 — MCP Governance');
      expect(preview.inquiry?.decision).toBe('Decision: ADR-02: Scoped Tool Contracts');
      expect(preview.plainText).toContain('Architecture Inquiry: AI Systems & MCPs');
    });

    it('counts and lists only projects with featured: true while excluding featured: false and undefined', () => {
      const mixedProfile: LinkedInProfile = {
        ...baseProfile,
        projects: [
          {
            id: 'proj-true',
            name: 'Featured True Showcase',
            description: null,
            technologies: ['Angular'],
            startDate: '2026-01-01',
            endDate: null,
            url: null,
            featured: true,
          },
          {
            id: 'proj-false',
            name: 'Featured False Archive',
            description: null,
            technologies: ['C++'],
            startDate: '2024-01-01',
            endDate: null,
            url: null,
            featured: false,
          },
          {
            id: 'proj-undef',
            name: 'Featured Undefined Synced',
            description: null,
            technologies: ['TypeScript'],
            startDate: '2025-01-01',
            endDate: null,
            url: null,
          },
        ],
      };

      const metrics = computeHeroProofMetrics(mixedProfile, new Date('2026-06-15T00:00:00Z'), 'en');
      const featuredMetric = metrics.find((m) => m.id === 'featured-productions');
      expect(featuredMetric?.value).toBe('1');

      const brief = buildRecruiterBrief(mixedProfile, 'en', null, 'staff-engineering');
      expect(brief).toContain('Featured True Showcase');
      expect(brief).not.toContain('Featured False Archive');
      expect(brief).not.toContain('Featured Undefined Synced');
    });
  });
});
