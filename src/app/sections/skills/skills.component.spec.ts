import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  KeyboardNavigationService,
  type LinkedInProfile,
  type ProfileExperience,
  ProfileService,
  RoleLensService,
} from '@core';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import profileJson from '../../../assets/data/profile.synced.json';
import { SkillEvidencePanelComponent } from './skill-evidence-panel.component';
import { SkillsComponent } from './skills.component';

describe('SkillsComponent', () => {
  let component: SkillsComponent;
  let fixture: ComponentFixture<SkillsComponent>;
  let profileService: ProfileService;

  const mockProfile: LinkedInProfile = {
    _meta: {
      source: 'linkedin',
      syncedAt: '2024-01-15T10:00:00Z',
      profileId: 'test-id',
    },
    firstName: 'John',
    lastName: 'Doe',
    fullName: 'John Doe',
    headline: 'Senior Developer',
    email: 'john@example.com',
    linkedInUrl: 'https://linkedin.com/in/johndoe',
    vanityName: 'johndoe',
    profilePictureUrl: null,
    location: {
      city: 'Madrid',
      country: 'Spain',
      countryCode: 'ES',
    },
    summary: 'Developer',
    industry: 'Technology',
    experience: [],
    education: [],
    skills: [
      { name: 'Angular', expert: true },
      { name: 'TypeScript', expert: true },
      { name: 'Node.js', expert: true },
      { name: 'React', expert: true },
      { name: 'Python', expert: true },
      { name: 'AWS', expert: false },
      { name: 'Docker', expert: false },
      { name: 'Kubernetes', expert: false },
      { name: 'GraphQL', expert: false },
    ],
    certifications: [],
    projects: [],
    languages: [],
    contactInfo: {
      email: 'john@example.com',
      website: null,
      github: null,
      twitter: null,
    },
    interests: [],
    honors: [],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SkillsComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: signal<LinkedInProfile | null>(null),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SkillsComponent);
    component = fixture.componentInstance;
    profileService = TestBed.inject(ProfileService);
  });

  afterEach(() => {
    window.history.replaceState({}, '', window.location.pathname);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should separate expert and additional skills', () => {
    profileService.profile.set(mockProfile);
    const expertSkills = component.getExpertSkills();
    const additionalSkills = component.getAdditionalSkills();

    expect(expertSkills.length).toBe(5);
    expect(expertSkills.every((s) => s.isExpert)).toBe(true);
    expect(additionalSkills.length).toBe(4);
    expect(additionalSkills.every((s) => !s.isExpert)).toBe(true);
  });

  it('should handle empty skills array', () => {
    const profileNoSkills = { ...mockProfile, skills: [] };
    profileService.profile.set(profileNoSkills);

    expect(component.getExpertSkills()).toEqual([]);
    expect(component.getAdditionalSkills()).toEqual([]);
  });

  it('should handle null profile', () => {
    profileService.profile.set(null);

    expect(component.getExpertSkills()).toEqual([]);
    expect(component.getAdditionalSkills()).toEqual([]);
  });

  it('should render expert skills', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const expertItems = fixture.nativeElement.querySelectorAll('[data-testid="skill-item-expert"]');
    expect(expertItems.length).toBe(5);
  });

  it('should render additional skills', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const additionalItems = fixture.nativeElement.querySelectorAll(
      '[data-testid="additional-skills-list"] li'
    );
    expect(additionalItems.length).toBe(4);
  });

  it('should have correct section id for navigation', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('section');
    expect(section.getAttribute('id')).toBe('skills');
  });

  it('should render skills group subtitles', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const subtitles = fixture.nativeElement.querySelectorAll('.skills-subtitle');
    expect(subtitles.length).toBe(2);

    const subtitleTexts = Array.from(subtitles).map((el) =>
      (el as HTMLElement).textContent?.trim()
    );
    expect(subtitleTexts).toContain('STARRING');
    expect(subtitleTexts).toContain('ALSO FEATURING');
  });

  describe('dynamic scoring from experience', () => {
    const currentYear = new Date().getFullYear();

    const profileWithExperience: LinkedInProfile = {
      ...mockProfile,
      skills: [
        { name: 'Angular', expert: true },
        { name: 'TypeScript', expert: true },
        { name: 'Node.js', expert: true },
        { name: 'Java', expert: true },
        { name: 'PHP', expert: true },
        { name: 'RxJS', expert: false },
      ],
      experience: [
        {
          id: 'e1',
          title: 'Frontend Architect',
          company: 'Current Co',
          companyLogoUrl: null,
          location: null,
          employmentType: 'Full-time',
          startDate: `${currentYear - 3}-01-01`,
          endDate: null,
          isCurrent: true,
          description: null,
          skills: ['Angular', 'TypeScript'],
        },
        {
          id: 'e2',
          title: 'Senior Dev',
          company: 'Mid Co',
          companyLogoUrl: null,
          location: null,
          employmentType: 'Full-time',
          startDate: `${currentYear - 5}-01-01`,
          endDate: `${currentYear - 3}-01-01`,
          isCurrent: false,
          description: null,
          skills: ['Angular', 'TypeScript'],
        },
        {
          id: 'e3',
          title: 'Junior Dev',
          company: 'Old Co',
          companyLogoUrl: null,
          location: null,
          employmentType: 'Full-time',
          startDate: `${currentYear - 10}-01-01`,
          endDate: `${currentYear - 7}-01-01`,
          isCurrent: false,
          description: null,
          skills: ['Java', 'PHP', 'Angular'],
        },
      ],
    };

    it('should demote skills that were not used recently to additional', () => {
      profileService.profile.set(profileWithExperience);

      const additional = component.getAdditionalSkills().map((s) => s.name);
      expect(additional).toContain('Java');
      expect(additional).toContain('PHP');
      expect(additional).not.toContain('Angular');
      expect(additional).not.toContain('TypeScript');
    });

    it('should keep skills as expert when present in current or recent experience', () => {
      profileService.profile.set(profileWithExperience);

      const expert = component.getExpertSkills().map((s) => s.name);
      expect(expert).toContain('Angular');
      expect(expert).toContain('TypeScript');
    });

    it('should keep skills as expert via JSON fallback when no experience evidence', () => {
      profileService.profile.set(profileWithExperience);

      const expert = component.getExpertSkills().map((s) => s.name);
      // Node.js no aparece en experiencias → fallback al flag del JSON (expert:true)
      expect(expert).toContain('Node.js');
    });

    it('should select top 3 headliners sorted by count and total years', () => {
      profileService.profile.set(profileWithExperience);

      const headliners = component.headlinerSkills();
      // Angular aparece en 3 experiencias con isCurrent → lidera
      // TypeScript aparece en 2 experiencias con isCurrent → segunda
      // No hay terceros candidatos con isCurrent → 2 headliners (no 3)
      expect(headliners.length).toBe(2);
      expect(headliners[0].name).toBe('Angular');
      expect(headliners[1].name).toBe('TypeScript');
      expect(headliners.every((s) => s.isHeadliner)).toBe(true);
      expect(headliners.every((s) => s.isCurrent)).toBe(true);
    });

    it('should not include headliners in expertSkills signal', () => {
      profileService.profile.set(profileWithExperience);

      const headlinerNames = component.headlinerSkills().map((s) => s.name);
      const expertOnly = component.expertSkills().map((s) => s.name);
      for (const name of headlinerNames) {
        expect(expertOnly).not.toContain(name);
      }
    });

    it('should render the LEADING ROLES group when there are headliners', () => {
      profileService.profile.set(profileWithExperience);
      fixture.detectChanges();

      const headlinerItems = fixture.nativeElement.querySelectorAll(
        '[data-testid="skill-item-headliner"]'
      );
      expect(headlinerItems.length).toBe(2);

      const subtitles = Array.from(fixture.nativeElement.querySelectorAll('.skills-subtitle')).map(
        (el) => (el as HTMLElement).textContent?.trim()
      );
      expect(subtitles).toContain('LEADING ROLES');
    });

    it('should skip experiences with null or invalid dates when computing totalYears and lastYear', () => {
      const profileWithBadDates: LinkedInProfile = {
        ...mockProfile,
        skills: [
          { name: 'Angular', expert: true },
          { name: 'TypeScript', expert: false },
        ],
        experience: [
          {
            id: 'e-null',
            title: 'Null Start Role',
            company: 'Null Co',
            companyLogoUrl: null,
            location: null,
            employmentType: 'Full-time',
            startDate: null,
            endDate: null,
            isCurrent: false,
            description: null,
            skills: ['Angular', 'TypeScript'],
          },
          {
            id: 'e-invalid',
            title: 'Invalid Date Role',
            company: 'Bad Co',
            companyLogoUrl: null,
            location: null,
            employmentType: 'Full-time',
            startDate: 'not-a-date',
            endDate: 'also-invalid',
            isCurrent: false,
            description: null,
            skills: ['Angular', 'TypeScript'],
          },
          {
            id: 'e-valid',
            title: 'Valid Role',
            company: 'Good Co',
            companyLogoUrl: null,
            location: null,
            employmentType: 'Full-time',
            startDate: `${currentYear - 2}-01-01`,
            endDate: null,
            isCurrent: true,
            description: null,
            skills: ['Angular'],
          },
        ],
      };

      profileService.profile.set(profileWithBadDates);
      fixture.detectChanges();

      const angular = component.getExpertSkills().find((s) => s.name === 'Angular');
      expect(angular).toBeDefined();
      expect(angular?.totalYears).toBe(2);
      expect(angular?.lastYear).toBe(currentYear);

      const typescript = component.getAdditionalSkills().find((s) => s.name === 'TypeScript');
      expect(typescript).toBeDefined();
      expect(typescript?.totalYears).toBe(0);
      expect(typescript?.lastYear).toBe(0);
      expect(fixture.nativeElement.textContent).not.toContain('1970');
      expect(fixture.nativeElement.textContent).not.toContain('NaN');
    });

    it('should match skill aliases across experiences', () => {
      const aliasProfile: LinkedInProfile = {
        ...mockProfile,
        skills: [
          { name: 'CSS', expert: true },
          { name: 'AI', expert: false },
        ],
        experience: [
          {
            id: 'e1',
            title: 'Architect',
            company: 'Current Co',
            companyLogoUrl: null,
            location: null,
            employmentType: 'Full-time',
            startDate: `${currentYear - 2}-01-01`,
            endDate: null,
            isCurrent: true,
            description: null,
            skills: ['Cascading Style Sheets (CSS)', 'IA'],
          },
          {
            id: 'e2',
            title: 'Developer',
            company: 'Prev Co',
            companyLogoUrl: null,
            location: null,
            employmentType: 'Full-time',
            startDate: `${currentYear - 5}-01-01`,
            endDate: `${currentYear - 2}-01-01`,
            isCurrent: false,
            description: null,
            skills: ['Cascading Style Sheets'],
          },
        ],
      };

      profileService.profile.set(aliasProfile);

      const allExpert = component.getExpertSkills();
      const css = allExpert.find((s) => s.name === 'CSS');
      const ai = allExpert.find((s) => s.name === 'AI');

      expect(css).toMatchObject({
        count: 2,
        totalYears: 5,
        lastYear: currentYear,
        isCurrent: true,
        isExpert: true,
      });
      expect(ai).toMatchObject({
        count: 1,
        totalYears: 2,
        lastYear: currentYear,
        isCurrent: true,
        isExpert: true,
      });
    });

    it('should deduplicate normalized skill aliases within a single experience', () => {
      const duplicateProfile: LinkedInProfile = {
        ...mockProfile,
        skills: [{ name: 'CSS', expert: true }],
        experience: [
          {
            id: 'e1',
            title: 'Frontend Lead',
            company: 'Current Co',
            companyLogoUrl: null,
            location: null,
            employmentType: 'Full-time',
            startDate: `${currentYear - 4}-01-01`,
            endDate: null,
            isCurrent: true,
            description: null,
            skills: ['CSS', 'Cascading Style Sheets (CSS)', 'Cascading Style Sheets', ' css '],
          },
        ],
      };

      profileService.profile.set(duplicateProfile);

      const css = component.getExpertSkills().find((s) => s.name === 'CSS');
      expect(css).toMatchObject({
        count: 1,
        totalYears: 4,
        lastYear: currentYear,
        isCurrent: true,
        isExpert: true,
      });
    });

    it('should fall back to JSON expert flag and zero stats when skill has no experience evidence', () => {
      const fallbackProfile: LinkedInProfile = {
        ...mockProfile,
        skills: [
          { name: 'Web Workers', expert: true },
          { name: 'Playwright', expert: false },
        ],
        experience: [
          {
            id: 'e1',
            title: 'Engineer',
            company: 'Current Co',
            companyLogoUrl: null,
            location: null,
            employmentType: 'Full-time',
            startDate: `${currentYear - 2}-01-01`,
            endDate: null,
            isCurrent: true,
            description: null,
            skills: ['Angular'],
          },
        ],
      };

      profileService.profile.set(fallbackProfile);

      const webWorkers = component.expertSkills().find((s) => s.name === 'Web Workers');
      const playwright = component.additionalSkills().find((s) => s.name === 'Playwright');

      expect(webWorkers).toEqual({
        name: 'Web Workers',
        count: 0,
        totalYears: 0,
        lastYear: 0,
        isCurrent: false,
        isExpert: true,
        isHeadliner: false,
      });
      expect(playwright).toEqual({
        name: 'Playwright',
        count: 0,
        totalYears: 0,
        lastYear: 0,
        isCurrent: false,
        isExpert: false,
        isHeadliner: false,
      });
    });

    it('should handle endDate: null using currentYear with a minimum duration of 1 year', () => {
      const ongoingProfile: LinkedInProfile = {
        ...mockProfile,
        skills: [
          { name: 'Angular', expert: true },
          { name: 'TypeScript', expert: true },
        ],
        experience: [
          {
            id: 'e1',
            title: 'New Role',
            company: 'Current Co',
            companyLogoUrl: null,
            location: null,
            employmentType: 'Full-time',
            startDate: `${currentYear}-01-01`,
            endDate: null,
            isCurrent: true,
            description: null,
            skills: ['Angular'],
          },
          {
            id: 'e2',
            title: 'Ongoing Role',
            company: 'Side Co',
            companyLogoUrl: null,
            location: null,
            employmentType: 'Full-time',
            startDate: `${currentYear - 3}-06-01`,
            endDate: null,
            isCurrent: false,
            description: null,
            skills: ['TypeScript'],
          },
        ],
      };

      profileService.profile.set(ongoingProfile);

      const angular = component.getExpertSkills().find((s) => s.name === 'Angular');
      const ts = component.getExpertSkills().find((s) => s.name === 'TypeScript');

      expect(angular).toMatchObject({
        count: 1,
        totalYears: 1,
        lastYear: currentYear,
        isCurrent: true,
        isExpert: true,
      });
      expect(ts).toMatchObject({
        count: 1,
        totalYears: 3,
        lastYear: currentYear,
        isCurrent: false,
        isExpert: true,
      });
    });

    it('should break headliner ties by count, then totalYears, and preserve order on full ties', () => {
      const tieBreakProfile: LinkedInProfile = {
        ...mockProfile,
        skills: [
          { name: 'SkillA', expert: true },
          { name: 'SkillB', expert: true },
          { name: 'SkillC', expert: true },
          { name: 'SkillD', expert: true },
          { name: 'NonCurrentTop', expert: true },
        ],
        experience: [
          {
            id: 'e1',
            title: 'Current Role',
            company: 'Now Co',
            companyLogoUrl: null,
            location: null,
            employmentType: 'Full-time',
            startDate: `${currentYear - 1}-01-01`,
            endDate: null,
            isCurrent: true,
            description: null,
            skills: ['SkillA', 'SkillB', 'SkillC', 'SkillD'],
          },
          {
            id: 'e2',
            title: 'Long Past Role',
            company: 'Long Co',
            companyLogoUrl: null,
            location: null,
            employmentType: 'Full-time',
            startDate: `${currentYear - 6}-01-01`,
            endDate: `${currentYear - 1}-01-01`,
            isCurrent: false,
            description: null,
            skills: ['SkillB', 'SkillC', 'NonCurrentTop'],
          },
          {
            id: 'e3',
            title: 'Short Past Role',
            company: 'Short Co',
            companyLogoUrl: null,
            location: null,
            employmentType: 'Full-time',
            startDate: `${currentYear - 3}-01-01`,
            endDate: `${currentYear - 2}-01-01`,
            isCurrent: false,
            description: null,
            skills: ['SkillA', 'NonCurrentTop'],
          },
          {
            id: 'e4',
            title: 'Extra Past Role',
            company: 'Extra Co',
            companyLogoUrl: null,
            location: null,
            employmentType: 'Full-time',
            startDate: `${currentYear - 4}-01-01`,
            endDate: `${currentYear - 3}-01-01`,
            isCurrent: false,
            description: null,
            skills: ['SkillD', 'NonCurrentTop'],
          },
        ],
      };

      profileService.profile.set(tieBreakProfile);

      // SkillB & SkillC: count=2, totalYears=6 (tied -> preserve input order: SkillB, SkillC)
      // SkillA & SkillD: count=2, totalYears=2 (tied -> preserve input order: SkillA wins 3rd slot)
      // NonCurrentTop: count=3, totalYears=7, but isCurrent=false -> excluded from headliners
      const headlinerNames = component.headlinerSkills().map((s) => s.name);
      expect(headlinerNames).toEqual(['SkillB', 'SkillC', 'SkillA']);
      expect(headlinerNames).not.toContain('SkillD');
      expect(headlinerNames).not.toContain('NonCurrentTop');
    });

    it('should produce exact scoring equivalence on src/assets/data/profile.json', () => {
      const realProfile = profileJson as LinkedInProfile;
      const aliases: Record<string, string> = {
        ia: 'ai',
        'cascading style sheets': 'css',
        'front-end engineering': 'front-end development',
      };
      const normalizeReference = (raw: string): string => {
        let value = raw.toLowerCase().trim();
        const parenAtEnd = value.match(/\(([^)]+)\)\s*$/);
        if (parenAtEnd) {
          value = parenAtEnd[1].trim();
        } else {
          value = value.replace(/\s*\([^)]*\)\s*/g, '').trim();
        }
        return aliases[value] ?? value;
      };

      const referenceScored = realProfile.skills.map((skill) => {
        const target = normalizeReference(skill.name);
        const matching = realProfile.experience.filter((exp) =>
          exp.skills.some((s) => normalizeReference(s) === target)
        );
        const count = matching.length;
        const totalYears = matching.reduce((sum, exp) => {
          if (!exp.startDate) return sum;
          const start = new Date(exp.startDate).getUTCFullYear();
          const end = exp.endDate ? new Date(exp.endDate).getUTCFullYear() : currentYear;
          return sum + Math.max(1, end - start);
        }, 0);
        const lastYear = matching.length
          ? Math.max(
              ...matching.map((exp) =>
                exp.endDate ? new Date(exp.endDate).getFullYear() : currentYear
              )
            )
          : 0;
        const isCurrent = matching.some((exp) => exp.isCurrent);
        const isExpert =
          matching.length > 0 ? isCurrent || lastYear >= currentYear - 3 : skill.expert;

        return {
          name: skill.name,
          count,
          totalYears,
          lastYear,
          isCurrent,
          isExpert,
          isHeadliner: false,
        };
      });

      const headlinerNames = new Set(
        [...referenceScored]
          .filter((s) => s.isExpert && s.isCurrent)
          .sort((a, b) => b.count - a.count || b.totalYears - a.totalYears)
          .slice(0, 3)
          .map((s) => s.name)
      );
      const expectedAll = referenceScored.map((s) => ({
        ...s,
        isHeadliner: headlinerNames.has(s.name),
      }));

      profileService.profile.set(realProfile);

      expect(component.headlinerSkills()).toEqual(expectedAll.filter((s) => s.isHeadliner));
      expect(component.expertSkills()).toEqual(
        expectedAll.filter((s) => s.isExpert && !s.isHeadliner)
      );
      expect(component.additionalSkills()).toEqual(expectedAll.filter((s) => !s.isExpert));
    });

    it('should scale linearly on large synthetic experience and skill sets', () => {
      const experienceCount = 400;
      const skillCount = 200;

      const syntheticExperiences: ProfileExperience[] = Array.from(
        { length: experienceCount },
        (_, i) => ({
          id: `syn-exp-${i}`,
          title: `Role ${i}`,
          company: `Company ${i}`,
          companyLogoUrl: null,
          location: null,
          employmentType: 'Full-time',
          startDate: `${currentYear - (i % 5) - 2}-01-01`,
          endDate: i === 0 ? null : `${currentYear - (i % 5)}-01-01`,
          isCurrent: i === 0,
          description: null,
          skills: Array.from({ length: 20 }, (__, k) => `Skill ${(i + k) % skillCount}`),
        })
      );

      const syntheticSkills = Array.from({ length: skillCount }, (_, i) => ({
        name: `Skill ${i}`,
        expert: i % 2 === 0,
      }));

      const largeProfile: LinkedInProfile = {
        ...mockProfile,
        experience: syntheticExperiences,
        skills: syntheticSkills,
      };

      const start = performance.now();
      profileService.profile.set(largeProfile);
      const headliners = component.headlinerSkills();
      const experts = component.expertSkills();
      const additionals = component.additionalSkills();
      const elapsedMs = performance.now() - start;

      expect(headliners.length).toBe(3);
      expect(headliners.length + experts.length + additionals.length).toBe(skillCount);
      // Every skill appears in 400 * 20 / 200 = 40 experiences
      expect(headliners.every((s) => s.count === 40)).toBe(true);
      expect(elapsedMs).toBeLessThan(500);
    });

    it('should not override h3 headings or li skill items with aria-label', () => {
      profileService.profile.set(profileWithExperience);
      fixture.detectChanges();

      const headingsWithAriaLabel = fixture.nativeElement.querySelectorAll('h3[aria-label]');
      const itemsWithAriaLabel = fixture.nativeElement.querySelectorAll('li[aria-label]');
      expect(headingsWithAriaLabel.length).toBe(0);
      expect(itemsWithAriaLabel.length).toBe(0);
    });
  });

  describe('interactive cross-evidence panel', () => {
    const currentYear = new Date().getFullYear();

    const interactiveProfile: LinkedInProfile = {
      ...mockProfile,
      skills: [
        { name: 'Angular', expert: true },
        { name: 'AI', expert: true },
        { name: 'Playwright', expert: false },
        { name: 'Docker', expert: false },
      ],
      experience: [
        {
          id: 'exp-1',
          title: 'Front End Architect',
          company: 'knowmad mood',
          companyLogoUrl: null,
          location: null,
          employmentType: 'Full-time',
          startDate: `${currentYear - 3}-01-01`,
          endDate: null,
          isCurrent: true,
          description: null,
          skills: ['Angular', 'IA'],
        },
        {
          id: 'exp-2',
          title: 'Senior Software Developer',
          company: 'Tasafy',
          companyLogoUrl: null,
          location: null,
          employmentType: 'Full-time',
          startDate: `${currentYear - 5}-01-01`,
          endDate: `${currentYear - 3}-01-01`,
          isCurrent: false,
          description: null,
          skills: ['Angular'],
        },
      ],
      projects: [
        {
          id: 'proj-004',
          name: 'Angular-helpers',
          featured: true,
          category: 'GitHub · Open Source',
          description: 'Monorepo of Angular helper libraries',
          technologies: ['Angular', 'Playwright'],
          startDate: `${currentYear}-01-01`,
          endDate: null,
          url: 'https://github.com/Gaspar1992/angular-helpers',
          images: [],
        },
      ],
    };

    it('should render accessible buttons with aria-expanded and conditional aria-controls across all tiers', () => {
      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      const buttons = fixture.nativeElement.querySelectorAll(
        'button.skill-btn'
      ) as NodeListOf<HTMLButtonElement>;
      expect(buttons.length).toBe(4);

      for (const btn of Array.from(buttons)) {
        expect(btn.getAttribute('aria-expanded')).toBe('false');
        expect(btn.getAttribute('aria-controls')).toBeNull();
      }
    });

    it('should open cross-evidence panel with matching experiences and projects on click', () => {
      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      const angularBtn = fixture.nativeElement.querySelector(
        '#skill-btn-angular'
      ) as HTMLButtonElement;
      angularBtn.click();
      fixture.detectChanges();

      expect(angularBtn.getAttribute('aria-expanded')).toBe('true');
      expect(angularBtn.getAttribute('aria-controls')).toBe('skill-evidence-panel');

      const otherButtons = Array.from(
        fixture.nativeElement.querySelectorAll('button.skill-btn') as NodeListOf<HTMLButtonElement>
      ).filter((btn) => btn !== angularBtn);
      for (const btn of otherButtons) {
        expect(btn.getAttribute('aria-controls')).toBeNull();
      }

      const panel = fixture.nativeElement.querySelector('[data-testid="skill-evidence-panel"]');
      expect(panel).toBeTruthy();
      expect(panel.textContent).toContain('Evidence for Angular');
      expect(panel.textContent).toContain('EXPERIENCE (2)');
      expect(panel.textContent).toContain('Front End Architect');
      expect(panel.textContent).toContain('knowmad mood');
      expect(panel.textContent).toContain('PROJECTS (1)');
      expect(panel.textContent).toContain('Angular-helpers');

      // Clicking the active skill again collapses the panel
      angularBtn.click();
      fixture.detectChanges();
      expect(angularBtn.getAttribute('aria-expanded')).toBe('false');
      expect(angularBtn.getAttribute('aria-controls')).toBeNull();
      expect(
        fixture.nativeElement.querySelector('[data-testid="skill-evidence-panel"]')
      ).toBeNull();
    });

    it('should match experience aliases and project technologies using normalizeSkillName', () => {
      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      const aiEvidence = component.getEvidenceForSkill('AI');
      expect(aiEvidence.experiences.map((e) => e.id)).toEqual(['exp-1']);
      expect(aiEvidence.projects).toEqual([]);

      const playwrightEvidence = component.getEvidenceForSkill('Playwright');
      expect(playwrightEvidence.experiences).toEqual([]);
      expect(playwrightEvidence.projects.map((p) => p.id)).toEqual(['proj-004']);
    });

    it('should navigate and highlight target experience or project from evidence panel', () => {
      const highlightService = TestBed.inject(SectionHighlightService);
      const highlightSpy = vi
        .spyOn(highlightService, 'highlightAndNavigate')
        .mockImplementation(() => {});

      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      const angularBtn = fixture.nativeElement.querySelector(
        '#skill-btn-angular'
      ) as HTMLButtonElement;
      angularBtn.click();
      fixture.detectChanges();

      const firstExpBtn = fixture.nativeElement.querySelector(
        '[data-testid="evidence-experience-item"]'
      ) as HTMLButtonElement;
      firstExpBtn.click();

      expect(highlightSpy).toHaveBeenCalledWith({
        section: 'experience',
        itemIds: ['exp-1'],
        focusItemId: 'exp-1',
        skillName: 'Angular',
      });

      const viewProjectsBtn = fixture.nativeElement.querySelector(
        '[data-testid="evidence-view-projects"]'
      ) as HTMLButtonElement;
      viewProjectsBtn.click();

      expect(highlightSpy).toHaveBeenCalledWith({
        section: 'projects',
        itemIds: ['proj-004'],
        focusItemId: 'proj-004',
        skillName: 'Angular',
      });
    });

    it('should show empty state when a skill has no linked experiences or projects and close on button click', () => {
      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      const dockerBtn = fixture.nativeElement.querySelector(
        '#skill-btn-docker'
      ) as HTMLButtonElement;
      dockerBtn.click();
      fixture.detectChanges();

      const empty = fixture.nativeElement.querySelector('[data-testid="evidence-empty"]');
      expect(empty?.textContent).toContain('No linked roles or projects recorded for Docker yet.');

      const closeBtn = fixture.nativeElement.querySelector(
        '[data-testid="evidence-close-btn"]'
      ) as HTMLButtonElement;
      closeBtn.click();
      fixture.detectChanges();

      expect(
        fixture.nativeElement.querySelector('[data-testid="skill-evidence-panel"]')
      ).toBeNull();
    });

    it('should index project technologies via taxonomy aliases and relatedSkills without duplicates', () => {
      const taxonomyProfile: LinkedInProfile = {
        ...interactiveProfile,
        skills: [
          { name: 'AI', expert: true },
          { name: 'Architectural Design', expert: true },
          { name: 'Browser APIs', expert: false },
        ],
        projects: [
          {
            id: 'proj-006',
            name: 'AI Systems & MCPs',
            featured: true,
            category: 'AI Workflows · Agentic Systems',
            description: 'AI workflows and MCPs',
            technologies: ['AI Workflows', 'MCPs', 'Subagents', 'Custom Skills'],
            relatedSkills: ['AI'],
            startDate: `${currentYear}-01-01`,
            endDate: null,
            url: null,
            images: [],
          },
          {
            id: 'proj-004',
            name: 'Angular-helpers',
            featured: true,
            category: 'GitHub · Open Source',
            description: 'Safe Web API helpers',
            technologies: ['Angular', 'TypeScript'],
            relatedSkills: ['Browser APIs', 'Application Security'],
            startDate: `${currentYear}-01-01`,
            endDate: null,
            url: 'https://github.com/Gaspar1992/angular-helpers',
            images: [],
          },
        ],
      };

      profileService.profile.set(taxonomyProfile);
      fixture.detectChanges();

      const aiEvidence = component.getEvidenceForSkill('AI');
      expect(aiEvidence.projects.map((p) => p.id)).toEqual(['proj-006']);

      const browserApisEvidence = component.getEvidenceForSkill('Browser APIs');
      expect(browserApisEvidence.projects.map((p) => p.id)).toEqual(['proj-004']);
    });

    it('should open evidence panel when SectionHighlightService emits a pendingSkillSelection', () => {
      const highlightService = TestBed.inject(SectionHighlightService);
      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      highlightService.pendingSkillSelection.set({ skillName: 'AI', requestId: 1 });
      fixture.detectChanges();

      expect(component.selectedSkillName()).toBe('AI');
      expect(highlightService.pendingSkillSelection()).toBeNull();

      const panel = fixture.nativeElement.querySelector(
        '[data-testid="skill-evidence-panel"]'
      ) as HTMLElement;
      expect(panel).toBeTruthy();
      expect(panel.textContent).toContain('Evidence for AI');

      const status = fixture.nativeElement.querySelector(
        '[data-testid="skills-evidence-status"]'
      ) as HTMLElement;
      expect(status.textContent?.trim()).toBe('Showing evidence for AI: 1 role.');
    });

    it('should mount a persistent polite status live region before interaction', () => {
      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      const status = fixture.nativeElement.querySelector(
        '[data-testid="skills-evidence-status"]'
      ) as HTMLElement;
      expect(status).toBeTruthy();
      expect(status.classList.contains('sr-only')).toBe(true);
      expect(status.getAttribute('role')).toBe('status');
      expect(status.getAttribute('aria-live')).toBe('polite');
      expect(status.getAttribute('aria-atomic')).toBe('true');
      expect(status.textContent?.trim()).toBe('');
    });

    it('should announce status on open, switch, empty state, and close', () => {
      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      const status = fixture.nativeElement.querySelector(
        '[data-testid="skills-evidence-status"]'
      ) as HTMLElement;
      const angularBtn = fixture.nativeElement.querySelector(
        '#skill-btn-angular'
      ) as HTMLButtonElement;
      const aiBtn = fixture.nativeElement.querySelector('#skill-btn-ai') as HTMLButtonElement;
      const playwrightBtn = fixture.nativeElement.querySelector(
        '#skill-btn-playwright'
      ) as HTMLButtonElement;
      const dockerBtn = fixture.nativeElement.querySelector(
        '#skill-btn-docker'
      ) as HTMLButtonElement;

      // Open with both roles and projects
      angularBtn.click();
      fixture.detectChanges();
      expect(status.textContent?.trim()).toBe(
        'Showing evidence for Angular: 2 roles and 1 project.'
      );

      // Switch to skill with only roles
      aiBtn.click();
      fixture.detectChanges();
      expect(status.textContent?.trim()).toBe('Showing evidence for AI: 1 role.');

      // Switch across groups to skill with only projects
      playwrightBtn.click();
      fixture.detectChanges();
      expect(status.textContent?.trim()).toBe('Showing evidence for Playwright: 1 project.');

      // Switch to skill with empty evidence
      dockerBtn.click();
      fixture.detectChanges();
      expect(status.textContent?.trim()).toBe(
        'No linked roles or projects recorded for Docker yet.'
      );

      // Close by clicking active skill button again
      dockerBtn.click();
      fixture.detectChanges();
      expect(status.textContent?.trim()).toBe('Closed evidence panel for Docker.');
    });

    it('should move focus to #skill-evidence-panel on open and switch across groups', () => {
      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      const angularBtn = fixture.nativeElement.querySelector(
        '#skill-btn-angular'
      ) as HTMLButtonElement;
      const aiBtn = fixture.nativeElement.querySelector('#skill-btn-ai') as HTMLButtonElement;
      const dockerBtn = fixture.nativeElement.querySelector(
        '#skill-btn-docker'
      ) as HTMLButtonElement;

      // Open in headliners group
      angularBtn.focus();
      angularBtn.click();
      fixture.detectChanges();

      const headlinerPanel = fixture.nativeElement.querySelector(
        '#skill-evidence-panel'
      ) as HTMLElement;
      expect(headlinerPanel).toBeTruthy();
      expect(headlinerPanel.getAttribute('tabindex')).toBe('-1');
      expect(document.activeElement).toBe(headlinerPanel);

      // Switch within the same group (headliners -> headliners)
      aiBtn.focus();
      aiBtn.click();
      fixture.detectChanges();
      const sameGroupPanel = fixture.nativeElement.querySelector(
        '#skill-evidence-panel'
      ) as HTMLElement;
      expect(document.activeElement).toBe(sameGroupPanel);

      // Switch across groups (headliners -> additional)
      dockerBtn.focus();
      dockerBtn.click();
      fixture.detectChanges();
      const crossGroupPanel = fixture.nativeElement.querySelector(
        '#skill-evidence-panel'
      ) as HTMLElement;
      expect(crossGroupPanel).toBeTruthy();
      expect(document.activeElement).toBe(crossGroupPanel);

      // Clicking the active skill button again keeps focus on that button
      dockerBtn.focus();
      dockerBtn.click();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('#skill-evidence-panel')).toBeNull();
      expect(document.activeElement).toBe(dockerBtn);
    });

    it('should restore focus to trigger button on close button click', () => {
      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      const angularBtn = fixture.nativeElement.querySelector(
        '#skill-btn-angular'
      ) as HTMLButtonElement;
      angularBtn.click();
      fixture.detectChanges();

      const closeBtn = fixture.nativeElement.querySelector(
        '[data-testid="evidence-close-btn"]'
      ) as HTMLButtonElement;
      closeBtn.click();
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('#skill-evidence-panel')).toBeNull();
      expect(document.activeElement).toBe(angularBtn);
    });

    it('should dismiss panel on Escape from a focused trigger button and restore focus', () => {
      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      const angularBtn = fixture.nativeElement.querySelector(
        '#skill-btn-angular'
      ) as HTMLButtonElement;
      const status = fixture.nativeElement.querySelector(
        '[data-testid="skills-evidence-status"]'
      ) as HTMLElement;

      angularBtn.click();
      fixture.detectChanges();

      // Simulate focus being on the trigger button when Escape is pressed
      angularBtn.focus();
      const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
      const stopPropagationSpy = vi.spyOn(escapeEvent, 'stopPropagation');
      angularBtn.dispatchEvent(escapeEvent);
      fixture.detectChanges();

      expect(stopPropagationSpy).toHaveBeenCalledTimes(1);
      expect(fixture.nativeElement.querySelector('#skill-evidence-panel')).toBeNull();
      expect(document.activeElement).toBe(angularBtn);
      expect(status.textContent?.trim()).toBe('Closed evidence panel for Angular.');
    });

    it('should dismiss panel on Escape from inside #skill-evidence-panel without duplicate close calls', () => {
      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      const closeSpy = vi.spyOn(component, 'closeEvidencePanel');
      const angularBtn = fixture.nativeElement.querySelector(
        '#skill-btn-angular'
      ) as HTMLButtonElement;
      const status = fixture.nativeElement.querySelector(
        '[data-testid="skills-evidence-status"]'
      ) as HTMLElement;

      angularBtn.click();
      fixture.detectChanges();

      const panel = fixture.nativeElement.querySelector('#skill-evidence-panel') as HTMLElement;
      const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
      panel.dispatchEvent(escapeEvent);
      fixture.detectChanges();

      expect(closeSpy).toHaveBeenCalledTimes(1);
      expect(fixture.nativeElement.querySelector('#skill-evidence-panel')).toBeNull();
      expect(document.activeElement).toBe(angularBtn);
      expect(status.textContent?.trim()).toBe('Closed evidence panel for Angular.');

      // Repeated closeEvidencePanel calls are idempotent and do not alter status
      component.closeEvidencePanel(true);
      fixture.detectChanges();
      expect(status.textContent?.trim()).toBe('Closed evidence panel for Angular.');
    });

    it('should ignore Escape inside #skills when no evidence panel is open', () => {
      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      const angularBtn = fixture.nativeElement.querySelector(
        '#skill-btn-angular'
      ) as HTMLButtonElement;
      const status = fixture.nativeElement.querySelector(
        '[data-testid="skills-evidence-status"]'
      ) as HTMLElement;

      const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
      const stopPropagationSpy = vi.spyOn(escapeEvent, 'stopPropagation');
      angularBtn.dispatchEvent(escapeEvent);
      fixture.detectChanges();

      expect(stopPropagationSpy).not.toHaveBeenCalled();
      expect(status.textContent?.trim()).toBe('');
    });
  });

  describe('SkillEvidencePanelComponent.getProjectSubtitle', () => {
    const createProject = (overrides: Partial<LinkedInProfile['projects'][number]> = {}) => ({
      id: 'proj-test',
      name: 'Test Project',
      description: null,
      startDate: null,
      endDate: null,
      url: null,
      technologies: [],
      associatedWith: null,
      ...overrides,
    });

    it('should recognize exact GitHub and YouTube hosts over http(s)', () => {
      const panelFixture = TestBed.createComponent(SkillEvidencePanelComponent);
      const panel = panelFixture.componentInstance;

      expect(
        panel.getProjectSubtitle(createProject({ url: 'https://github.com/Gaspar1992/portfolio' }))
      ).toBe('GitHub · Open Source');
      expect(
        panel.getProjectSubtitle(
          createProject({ url: 'https://www.github.com/Gaspar1992/portfolio' })
        )
      ).toBe('GitHub · Open Source');
      expect(
        panel.getProjectSubtitle(createProject({ url: 'https://www.youtube.com/watch?v=123' }))
      ).toBe('YouTube');
      expect(
        panel.getProjectSubtitle(createProject({ url: 'https://m.youtube.com/watch?v=123' }))
      ).toBe('YouTube');
      expect(panel.getProjectSubtitle(createProject({ url: 'https://youtu.be/abc123' }))).toBe(
        'YouTube'
      );
    });

    it('should reject spoofed or non-http(s) URLs containing github.com or youtube.com substrings', () => {
      const panelFixture = TestBed.createComponent(SkillEvidencePanelComponent);
      const panel = panelFixture.componentInstance;

      expect(panel.getProjectSubtitle(createProject({ url: 'https://evil-github.com/repo' }))).toBe(
        'Featured Production'
      );
      expect(
        panel.getProjectSubtitle(createProject({ url: 'https://github.com.evil.com/repo' }))
      ).toBe('Featured Production');
      expect(
        panel.getProjectSubtitle(createProject({ url: 'https://evil-youtube.com/watch?v=1' }))
      ).toBe('Featured Production');
      expect(
        panel.getProjectSubtitle(createProject({ url: 'https://youtube.com.evil.com/watch?v=1' }))
      ).toBe('Featured Production');
      expect(panel.getProjectSubtitle(createProject({ url: 'https://evil-youtu.be/abc' }))).toBe(
        'Featured Production'
      );
      expect(
        panel.getProjectSubtitle(
          createProject({ url: 'ftp://github.com/repo', associatedWith: 'Archive' })
        )
      ).toBe('Archive');
    });

    it('should hydrate #skills/<slug> after deferred profile load, sync hash on toggle/close, and render copy link', () => {
      const keyboardNav = TestBed.inject(KeyboardNavigationService);

      // Set hash before profile is loaded
      keyboardNav.setSectionHashState('skills', 'typescript', null, 'replace');
      fixture.detectChanges();
      expect(component.selectedSkillName()).toBeNull();

      // Load profile -> panel opens automatically
      profileService.profile.set(mockProfile);
      fixture.detectChanges();
      expect(component.selectedSkillName()).toBe('TypeScript');
      expect(
        fixture.nativeElement.querySelector('[data-testid="skill-evidence-copy-link"]')
      ).toBeTruthy();

      // Closing panel resets hash back to #skills
      component.closeEvidencePanel(false);
      fixture.detectChanges();
      expect(component.selectedSkillName()).toBeNull();
      expect(keyboardNav.activeHashSubPath()).toBeNull();
      expect(window.location.hash).toBe('#skills');

      // Toggling a skill updates hash to normalized slug
      component.toggleSkill('Node.js', 'expert');
      fixture.detectChanges();
      expect(keyboardNav.activeHashSubPath()).toBe('node-js');
      expect(window.location.hash).toBe('#skills/node-js');

      // Invalid slug is ignored safely
      component.closeEvidencePanel(false);
      keyboardNav.setSectionHashState('skills', 'unknown-skill-xyz', null, 'replace');
      fixture.detectChanges();
      expect(component.selectedSkillName()).toBeNull();
    });

    it('should index certifications, render certifications evidence subsection, announce count, and navigate to certifications', () => {
      const highlightService = TestBed.inject(SectionHighlightService);
      const highlightSpy = vi.spyOn(highlightService, 'highlightAndNavigate');

      profileService.profile.set({
        ...mockProfile,
        experience: [
          {
            id: 'exp-1',
            title: 'Front End Architect',
            company: 'knowmad mood',
            companyLogoUrl: null,
            location: 'Remote',
            employmentType: 'Full-time',
            startDate: '2022-07-01',
            endDate: null,
            isCurrent: true,
            description: 'Leading Angular architecture.',
            skills: ['Angular'],
          } as ProfileExperience,
        ],
        projects: [
          {
            id: 'proj-1',
            name: 'Angular Platform',
            description: 'Platform',
            url: null,
            technologies: ['Angular'],
            startDate: '2025-01-01',
            endDate: null,
          },
        ],
        certifications: [
          {
            id: 'cert-007',
            name: 'Advanced Angular Architecture (MEAN Stack)',
            issuingOrganization: 'Udemy',
            issueDate: '2019-07-01',
            expirationDate: null,
            credentialUrl: 'https://www.udemy.com/certificate/UC-S3CAR5MY',
            featured: true,
            order: 1,
            relatedSkills: ['Angular'],
          },
          {
            id: 'cert-002',
            name: 'Ionic 5: iOS, Android & PWA Apps with Angular',
            issuingOrganization: 'Udemy',
            issueDate: '2019-12-01',
            expirationDate: null,
            credentialUrl: 'https://www.udemy.com/certificate/UC-GQAS37AE',
            featured: false,
            order: 6,
            relatedSkills: ['Angular'],
          },
        ],
      });
      fixture.detectChanges();

      component.toggleSkill('Angular', 'headliners');
      fixture.detectChanges();

      const certsGroup = fixture.nativeElement.querySelector(
        '[data-testid="evidence-certifications-group"]'
      ) as HTMLElement;
      expect(certsGroup).toBeTruthy();
      const certButtons = certsGroup.querySelectorAll(
        '[data-testid="evidence-certification-item"]'
      );
      expect(certButtons.length).toBe(2);
      expect(certButtons[0].textContent).toContain('Advanced Angular Architecture (MEAN Stack)');
      expect(certButtons[0].textContent).toContain('Udemy (2019)');

      const statusEl = fixture.nativeElement.querySelector(
        '[data-testid="skills-evidence-status"]'
      ) as HTMLElement;
      expect(statusEl.textContent).toContain(
        'Showing evidence for Angular: 1 role, 1 project and 2 certifications.'
      );

      (certButtons[1] as HTMLButtonElement).click();
      expect(highlightSpy).toHaveBeenCalledWith({
        section: 'certifications',
        itemIds: ['cert-002'],
        focusItemId: 'cert-002',
        skillName: 'Angular',
      });

      const viewAllBtn = certsGroup.querySelector(
        '[data-testid="evidence-view-certifications"]'
      ) as HTMLButtonElement;
      viewAllBtn.click();
      expect(highlightSpy).toHaveBeenCalledWith({
        section: 'certifications',
        itemIds: ['cert-007', 'cert-002'],
        focusItemId: 'cert-007',
        skillName: 'Angular',
      });
    });
  });

  describe('role lens prioritization', () => {
    afterEach(() => {
      window.history.replaceState({}, '', window.location.pathname);
    });

    it('prioritizes and emphasizes role-aligned skills within each group without hiding any skill', () => {
      const roleLens = TestBed.inject(RoleLensService);
      profileService.profile.set({
        ...mockProfile,
        skills: [
          { name: 'JavaScript', expert: true },
          { name: 'AI', expert: true },
          { name: 'Team Management', expert: true },
          { name: 'CSS', expert: true },
          { name: 'Playwright', expert: false },
        ],
      });
      fixture.detectChanges();

      const totalBefore =
        component.headlinerSkills().length +
        component.expertSkills().length +
        component.additionalSkills().length;

      roleLens.setRoleFocus('ai-mcp-systems');
      fixture.detectChanges();

      const totalAfter =
        component.headlinerSkills().length +
        component.expertSkills().length +
        component.additionalSkills().length;
      expect(totalAfter).toBe(totalBefore);
      expect(component.expertSkills()[0].name).toBe('AI');
      expect(component.isRolePrioritySkill('AI')).toBe(true);
      expect(component.isRolePrioritySkill('CSS')).toBe(false);

      const badge = fixture.nativeElement.querySelector(
        '[data-testid="skills-role-lens-badge"]'
      ) as HTMLElement | null;
      expect(badge?.textContent?.trim()).toBe('PRIORITIZED FOR AI & MCP Systems');

      const aiBtn = fixture.nativeElement.querySelector(
        '#skill-btn-ai'
      ) as HTMLButtonElement | null;
      expect(aiBtn?.classList.contains('is-role-priority')).toBe(true);

      roleLens.setRoleFocus('staff-engineering');
      fixture.detectChanges();
      expect(component.expertSkills()[0].name).toBe('Team Management');
    });
  });
});
