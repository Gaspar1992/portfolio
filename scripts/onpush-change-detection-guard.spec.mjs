import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = join(import.meta.dirname, '..');
const SRC_APP_DIR = join(REPO_ROOT, 'src', 'app');

function collectProductionTsFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectProductionTsFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('OnPush change detection guard', () => {
  it('enforces ChangeDetectionStrategy.OnPush on every production component under src/app/', () => {
    const files = collectProductionTsFiles(SRC_APP_DIR);
    const componentFiles = [];
    const missingOnPush = [];

    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      if (!/@Component\s*\(/.test(source)) {
        continue;
      }
      componentFiles.push(relative(REPO_ROOT, file));
      if (!/changeDetection\s*:\s*ChangeDetectionStrategy\.OnPush/.test(source)) {
        missingOnPush.push(relative(REPO_ROOT, file));
      }
    }

    expect(componentFiles.length).toBeGreaterThanOrEqual(38);
    expect(missingOnPush).toEqual([]);
  });

  it('configures OnPush as the default component schematic strategy in angular.json', () => {
    const angularJson = JSON.parse(readFileSync(join(REPO_ROOT, 'angular.json'), 'utf8'));
    const componentSchematics =
      angularJson?.projects?.portfolio?.schematics?.['@schematics/angular:component'];

    expect(componentSchematics?.changeDetection).toBe('OnPush');
  });
});
