import { describe, expect, it } from 'vitest';
import { DateRangePipe } from './date-range.pipe';

describe('DateRangePipe', () => {
  const pipe = new DateRangePipe();

  it('formats current role with Present', () => {
    expect(pipe.transform('2022-03-01', null, true)).toBe('2022 — Present');
  });

  it('formats missing endDate as Present even when isCurrent is false', () => {
    expect(pipe.transform('2021-01-15', null, false)).toBe('2021 — Present');
  });

  it('formats completed range with start and end years', () => {
    expect(pipe.transform('2019-05-01', '2022-02-01', false)).toBe('2019 — 2022');
  });
});
