import type { ProfileExperience } from '@core';
import { describe, expect, it } from 'vitest';
import {
  abbreviateCompanyName,
  buildCareerArcModel,
  computeRoleDurationMonths,
  resolveCareerStage,
} from './experience-career-arc';

function makeExperience(overrides: Partial<ProfileExperience>): ProfileExperience {
  return {
    id: 'exp-test',
    title: 'Software Developer',
    company: 'Example Corp',
    companyLogoUrl: null,
    location: 'Remote',
    employmentType: 'Full-time',
    startDate: '2020-01-01',
    endDate: '2021-01-01',
    isCurrent: false,
    description: null,
    skills: [],
    ...overrides,
  };
}

describe('experience-career-arc', () => {
  const sixRoles: ProfileExperience[] = [
    makeExperience({
      id: 'exp-001',
      title: 'Front End Architect',
      company: 'knowmad mood',
      startDate: '2022-07-01',
      endDate: null,
      isCurrent: true,
      careerStage: 'architecture',
    }),
    makeExperience({
      id: 'exp-002',
      title: 'Senior Software Developer',
      company: 'Tasafy',
      startDate: '2021-11-01',
      endDate: '2022-07-01',
      isCurrent: false,
      description: 'Front-End Architect\nNx Monorepo',
      careerStage: 'architecture',
    }),
    makeExperience({
      id: 'exp-003',
      title: 'Business & Integration Arch Analyst',
      company: 'Accenture España',
      startDate: '2020-12-01',
      endDate: '2021-11-01',
      isCurrent: false,
      careerStage: 'engineering',
    }),
    makeExperience({
      id: 'exp-004',
      title: 'Middle Senior Developer',
      company: 'Teralco (CONVOTIS Iberia)',
      startDate: '2019-07-01',
      endDate: '2020-12-01',
      isCurrent: false,
      careerStage: 'engineering',
    }),
    makeExperience({
      id: 'exp-005',
      title: 'Analyst - Programmer',
      company: 'Recursos en la Red',
      startDate: '2017-08-01',
      endDate: '2019-06-01',
      isCurrent: false,
      careerStage: 'foundations',
    }),
    makeExperience({
      id: 'exp-006',
      title: 'Web Developer',
      company: 'Grupo Enfoca',
      employmentType: 'Internship',
      startDate: '2016-08-01',
      endDate: '2017-06-01',
      isCurrent: false,
      careerStage: 'foundations',
    }),
  ];

  it('respects explicit careerStage metadata and falls back deterministically when omitted', () => {
    const explicit = makeExperience({
      title: 'Web Developer',
      careerStage: 'architecture',
    });
    expect(resolveCareerStage(explicit)).toBe('architecture');

    const withoutMetadata = sixRoles.map(({ careerStage: _omitted, ...rest }) => rest);
    expect(withoutMetadata.map((role) => resolveCareerStage(role))).toEqual([
      'architecture',
      'architecture',
      'engineering',
      'engineering',
      'foundations',
      'foundations',
    ]);
  });

  it('computes UTC month durations for past and current roles', () => {
    const fixedNow = new Date('2027-01-02T00:00:00Z');
    expect(computeRoleDurationMonths(sixRoles[0], fixedNow)).toBe(54);
    expect(computeRoleDurationMonths(sixRoles[1], fixedNow)).toBe(8);
    expect(computeRoleDurationMonths(sixRoles[2], fixedNow)).toBe(11);
    expect(computeRoleDurationMonths(sixRoles[3], fixedNow)).toBe(17);
    expect(computeRoleDurationMonths(sixRoles[4], fixedNow)).toBe(22);
    expect(computeRoleDurationMonths(sixRoles[5], fixedNow)).toBe(10);
  });

  it('abbreviates company names cleanly for compact take chips', () => {
    expect(abbreviateCompanyName('knowmad mood')).toBe('knowmad mood');
    expect(abbreviateCompanyName('Tasafy')).toBe('Tasafy');
    expect(abbreviateCompanyName('Accenture España')).toBe('Accenture');
    expect(abbreviateCompanyName('Teralco (CONVOTIS Iberia)')).toBe('Teralco');
    expect(abbreviateCompanyName('Recursos en la Red')).toBe('Recursos');
    expect(abbreviateCompanyName('Grupo Enfoca')).toBe('Enfoca');
  });

  it('builds proportional 3-act segments and take-jump items in English and Spanish', () => {
    const fixedNow = new Date('2027-01-02T00:00:00Z');
    const enArc = buildCareerArcModel(sixRoles, 'en', fixedNow);

    expect(enArc.totalRoles).toBe(6);
    expect(enArc.totalMonths).toBe(122);
    expect(enArc.rangeLabel).toBe('2016–PRESENT');
    expect(enArc.segments.map((s) => s.stage)).toEqual([
      'architecture',
      'engineering',
      'foundations',
    ]);
    expect(enArc.segments[0]).toMatchObject({
      actNumeral: 'III',
      count: 2,
      months: 62,
      yearsFormatted: '5.2',
      rangeLabel: '2021–NOW',
    });
    expect(enArc.segments[1]).toMatchObject({
      actNumeral: 'II',
      count: 2,
      months: 28,
      yearsFormatted: '2.3',
      rangeLabel: '2019–21',
    });
    expect(enArc.segments[2]).toMatchObject({
      actNumeral: 'I',
      count: 2,
      months: 32,
      yearsFormatted: '2.7',
      rangeLabel: '2016–19',
    });
    expect(enArc.takes.map((t) => `${t.takeNumber} ${t.shortCompany}`)).toEqual([
      '01 knowmad mood',
      '02 Tasafy',
      '03 Accenture',
      '04 Teralco',
      '05 Recursos',
      '06 Enfoca',
    ]);

    const esArc = buildCareerArcModel(sixRoles, 'es', fixedNow);
    expect(esArc.rangeLabel).toBe('2016–ACTUALIDAD');
    expect(esArc.segments[0].rangeLabel).toBe('2021–HOY');
  });
});
