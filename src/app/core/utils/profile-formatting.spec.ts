import { describe, expect, it } from 'vitest';
import {
  ARCHITECT_TITLE_REGEX,
  formatLocationDisplay,
  formatUtcMonthYear,
  getCareerStartYear,
  isArchitectRoleTitle,
  parseValidUtcYear,
} from './profile-formatting.mjs';

describe('profile-formatting', () => {
  describe('parseValidUtcYear', () => {
    it('parses valid ISO dates in UTC regardless of host timezone', () => {
      expect(parseValidUtcYear('2016-01-01')).toBe(2016);
      expect(parseValidUtcYear('2022-07-01')).toBe(2022);
      expect(parseValidUtcYear(' 2020-01-01T00:00:00Z ')).toBe(2020);
    });

    it('returns null for missing, empty, or invalid inputs', () => {
      expect(parseValidUtcYear(null)).toBeNull();
      expect(parseValidUtcYear(undefined)).toBeNull();
      expect(parseValidUtcYear('')).toBeNull();
      expect(parseValidUtcYear('   ')).toBeNull();
      expect(parseValidUtcYear('not-a-date')).toBeNull();
    });
  });

  describe('formatUtcMonthYear', () => {
    it('returns Present when isCurrent is true', () => {
      expect(formatUtcMonthYear(null, true)).toBe('Present');
      expect(formatUtcMonthYear('2022-07-01', true)).toBe('Present');
    });

    it('formats ISO date-only strings in UTC without previous-month drift', () => {
      expect(formatUtcMonthYear('2022-07-01')).toBe('Jul 2022');
      expect(formatUtcMonthYear('2016-01-01', false)).toBe('Jan 2016');
      expect(formatUtcMonthYear('2020-09-01')).toBe('Sep 2020');
    });

    it('returns empty string for missing, empty, or invalid dates', () => {
      expect(formatUtcMonthYear(null)).toBe('');
      expect(formatUtcMonthYear(undefined)).toBe('');
      expect(formatUtcMonthYear('')).toBe('');
      expect(formatUtcMonthYear('   ')).toBe('');
      expect(formatUtcMonthYear('invalid-date')).toBe('');
    });
  });

  describe('getCareerStartYear', () => {
    it('computes the earliest valid UTC year regardless of experience order', () => {
      expect(
        getCareerStartYear([
          { startDate: '2022-07-01' },
          { startDate: '2016-01-01' },
          { startDate: '2019-03-01' },
        ])
      ).toBe('2016');
    });

    it('ignores missing or invalid startDate values when other entries are valid', () => {
      expect(
        getCareerStartYear([
          { startDate: null },
          { startDate: 'invalid' },
          { startDate: '2018-01-01' },
          { startDate: '' },
        ])
      ).toBe('2018');
    });

    it('returns fallback when experience is empty, missing, or has no valid dates', () => {
      expect(getCareerStartYear([])).toBe('2017');
      expect(getCareerStartYear(null)).toBe('2017');
      expect(getCareerStartYear(undefined)).toBe('2017');
      expect(getCareerStartYear([{ startDate: null }, { startDate: 'not-a-date' }])).toBe('2017');
      expect(getCareerStartYear([], '2015')).toBe('2015');
    });
  });

  describe('formatLocationDisplay', () => {
    it('prefers trimmed locationDisplay when present', () => {
      expect(
        formatLocationDisplay({
          locationDisplay: '  Alicante, Spain · CET · Remote  ',
          location: { city: 'Madrid', country: 'Spain' },
        })
      ).toBe('Alicante, Spain · CET · Remote');
    });

    it('falls back to joining non-empty city and country with ", "', () => {
      expect(
        formatLocationDisplay({
          locationDisplay: '   ',
          location: { city: 'Alicante', country: 'Spain' },
        })
      ).toBe('Alicante, Spain');
      expect(formatLocationDisplay({ location: { city: 'Alicante', country: '' } })).toBe(
        'Alicante'
      );
      expect(formatLocationDisplay({ location: { city: null, country: 'Spain' } })).toBe('Spain');
    });

    it('returns empty string when profile or location fields are missing', () => {
      expect(formatLocationDisplay(null)).toBe('');
      expect(formatLocationDisplay(undefined)).toBe('');
      expect(formatLocationDisplay({})).toBe('');
      expect(formatLocationDisplay({ location: { city: ' ', country: null } })).toBe('');
    });
  });

  describe('isArchitectRoleTitle', () => {
    it('matches English and Spanish architect role titles case-insensitively', () => {
      expect(ARCHITECT_TITLE_REGEX.test('Frontend Architect')).toBe(true);
      expect(isArchitectRoleTitle('Frontend Architect')).toBe(true);
      expect(isArchitectRoleTitle('Principal Solutions ARCHITECT')).toBe(true);
      expect(isArchitectRoleTitle('Arquitecto Frontend')).toBe(true);
      expect(isArchitectRoleTitle('Arquitecta de Software')).toBe(true);
    });

    it('rejects non-architect titles and missing or non-string values', () => {
      expect(isArchitectRoleTitle('Senior Software Engineer')).toBe(false);
      expect(isArchitectRoleTitle('Architecture Lead')).toBe(false);
      expect(isArchitectRoleTitle('Architectural Designer')).toBe(false);
      expect(isArchitectRoleTitle('')).toBe(false);
      expect(isArchitectRoleTitle(null)).toBe(false);
      expect(isArchitectRoleTitle(undefined)).toBe(false);
    });
  });
});
