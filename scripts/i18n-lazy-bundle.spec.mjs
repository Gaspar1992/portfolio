import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = resolve(import.meta.dirname, '..');
const SRC_DIR = join(ROOT_DIR, 'src');

function collectTsFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('Spanish UI copy lazy-loading boundary', () => {
  it('keeps ui-copy.ts type-only without runtime UI_COPY dictionary', () => {
    const content = readFileSync(join(SRC_DIR, 'app/core/i18n/ui-copy.ts'), 'utf8');
    expect(content).toContain("export type Locale = 'en' | 'es';");
    expect(content).toContain('export interface UiCopy');
    expect(content).not.toMatch(/\bexport\s+const\s+UI_COPY\b/);
    expect(content).not.toContain('ui-copy.es');
  });

  it('re-exports only types from src/app/core/index.ts for ui-copy', () => {
    const barrel = readFileSync(join(SRC_DIR, 'app/core/index.ts'), 'utf8');
    expect(barrel).toContain("export type * from './i18n/ui-copy';");
    expect(barrel).not.toContain('ui-copy.es');
    expect(barrel).not.toContain('ui-copy.en');
  });

  it('prevents static imports of ui-copy.es in non-spec source files', () => {
    const files = collectTsFiles(SRC_DIR);
    const staticEsImporters = [];

    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      if (/\b(?:import|export)\b[^;\n]*from\s+['"][^'"]*ui-copy\.es['"]/.test(content)) {
        staticEsImporters.push(relative(ROOT_DIR, file));
      }
    }

    expect(staticEsImporters).toEqual([]);
  });

  it('loads ui-copy.es dynamically in LocaleService and keeps DateRangePipe free of UI_COPY', () => {
    const localeService = readFileSync(
      join(SRC_DIR, 'app/core/services/locale.service.ts'),
      'utf8'
    );
    expect(localeService).toContain("import('../i18n/ui-copy.es')");

    const dateRangePipe = readFileSync(join(SRC_DIR, 'app/core/pipes/date-range.pipe.ts'), 'utf8');
    expect(dateRangePipe).not.toContain('UI_COPY');
    expect(dateRangePipe).not.toContain('ui-copy.es');
  });
});
