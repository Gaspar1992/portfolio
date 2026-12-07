import { describe, expect, it } from 'vitest';
import { UpperCasePipe } from './uppercase.pipe';

describe('UpperCasePipe', () => {
  const pipe = new UpperCasePipe();

  it('converts strings to uppercase', () => {
    expect(pipe.transform('Gaspar')).toBe('GASPAR');
  });

  it('returns empty string for null or undefined', () => {
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
    expect(pipe.transform('')).toBe('');
  });
});
