import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LocaleService } from '../services/locale.service';
import { DateRangePipe } from './date-range.pipe';

describe('DateRangePipe', () => {
  const pipe = new DateRangePipe();

  it('formats current role with Present', () => {
    expect(pipe.transform('2022-03-01', null, true)).toBe('2022 — Present');
  });

  it('formats current role with Actualidad when Spanish locale is specified', () => {
    expect(pipe.transform('2022-03-01', null, true, 'es')).toBe('2022 — Actualidad');
    expect(pipe.transform('2021-01-15', null, false, 'es')).toBe('2021 — Actualidad');
  });

  it('reacts to LocaleService when instantiated inside Angular DI', async () => {
    TestBed.configureTestingModule({});
    const localeService = TestBed.inject(LocaleService);
    const diPipe = TestBed.runInInjectionContext(() => new DateRangePipe());

    localeService.setLocale('en');
    expect(diPipe.transform('2022-03-01', null, true)).toBe('2022 — Present');

    localeService.setLocale('es');
    TestBed.flushEffects();
    await localeService.loadCopy();
    expect(diPipe.transform('2022-03-01', null, true)).toBe('2022 — Actualidad');
    localeService.setLocale('en');
    expect(diPipe.transform('2022-03-01', null, true)).toBe('2022 — Present');
  });

  it('formats missing endDate as Present even when isCurrent is false', () => {
    expect(pipe.transform('2021-01-15', null, false)).toBe('2021 — Present');
  });

  it('formats completed range with start and end years', () => {
    expect(pipe.transform('2019-05-01', '2022-02-01', false)).toBe('2019 — 2022');
  });

  it('returns empty string for null, empty, or invalid startDate instead of 1970 or NaN', () => {
    expect(pipe.transform(null, null, true)).toBe('');
    expect(pipe.transform(null, '2022-01-01', false)).toBe('');
    expect(pipe.transform('', null, false)).toBe('');
    expect(pipe.transform('   ', null, true)).toBe('');
    expect(pipe.transform('not-a-date', null, true)).toBe('');
    expect(pipe.transform('not-a-date', '2022-01-01', false)).toBe('');
  });

  it('omits invalid endDate instead of rendering NaN or 1970', () => {
    expect(pipe.transform('2020-01-01', 'invalid-date', false)).toBe('2020');
  });
});
