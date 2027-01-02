import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appendRoleFocusToUrl, normalizeRoleFocus } from '../utils/role-lens';
import { PlaybillDossierService } from './playbill-dossier.service';
import { RoleLensService } from './role-lens.service';

describe('RoleLensService', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', window.location.pathname);
  });

  afterEach(() => {
    window.history.replaceState({}, '', window.location.pathname);
    vi.restoreAllMocks();
  });

  it('defaults to frontend-architecture without mutating history when ?focus= is absent', () => {
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    const service = TestBed.inject(RoleLensService);

    expect(service.roleFocus()).toBe('frontend-architecture');
    expect(service.isExplicitFocus()).toBe(false);
    expect(service.hasActiveLens()).toBe(false);
    expect(replaceSpy).not.toHaveBeenCalled();
  });

  it('ignores invalid ?focus= values without mutating browser history', () => {
    window.history.replaceState({}, '', `${window.location.pathname}?focus=unknown-role`);
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    const service = TestBed.inject(RoleLensService);

    expect(service.roleFocus()).toBe('frontend-architecture');
    expect(service.isExplicitFocus()).toBe(false);
    expect(service.hasActiveLens()).toBe(false);
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(window.location.search).toBe('?focus=unknown-role');

    // Shareable URL strips the invalid focus value
    const shareable = new URL(service.buildShareableUrl('en'));
    expect(shareable.searchParams.has('focus')).toBe(false);
  });

  it('initializes from valid ?focus= query param (case-insensitive)', () => {
    window.history.replaceState({}, '', `${window.location.pathname}?lang=es&focus=AI-MCP-SYSTEMS`);
    const service = TestBed.inject(RoleLensService);

    expect(service.roleFocus()).toBe('ai-mcp-systems');
    expect(service.isExplicitFocus()).toBe(true);
    expect(service.hasActiveLens()).toBe(true);
  });

  it('syncs ?focus= to URL via history.replaceState and stays synchronized with PlaybillDossierService', () => {
    const roleLens = TestBed.inject(RoleLensService);
    const playbill = TestBed.inject(PlaybillDossierService);

    roleLens.setRoleFocus('staff-engineering');
    expect(roleLens.roleFocus()).toBe('staff-engineering');
    expect(playbill.roleFocus()).toBe('staff-engineering');
    expect(new URLSearchParams(window.location.search).get('focus')).toBe('staff-engineering');

    playbill.setRoleFocus('ai-mcp-systems');
    expect(roleLens.roleFocus()).toBe('ai-mcp-systems');
    expect(new URLSearchParams(window.location.search).get('focus')).toBe('ai-mcp-systems');

    roleLens.setRoleFocus('frontend-architecture');
    expect(roleLens.roleFocus()).toBe('frontend-architecture');
    expect(new URLSearchParams(window.location.search).get('focus')).toBe('frontend-architecture');
  });

  it('builds shareable URLs preserving both ?lang= and ?focus=', () => {
    const service = TestBed.inject(RoleLensService);
    service.setRoleFocus('ai-mcp-systems');

    const enUrl = new URL(service.buildShareableUrl('en', 'projects'));
    expect(enUrl.searchParams.get('focus')).toBe('ai-mcp-systems');
    expect(enUrl.searchParams.has('lang')).toBe(false);
    expect(enUrl.hash).toBe('#projects');

    const esUrl = new URL(service.buildShareableUrl('es', 'skills'));
    expect(esUrl.searchParams.get('lang')).toBe('es');
    expect(esUrl.searchParams.get('focus')).toBe('ai-mcp-systems');
    expect(esUrl.hash).toBe('#skills');
  });

  it('normalizes role focus values and appends focus query params safely', () => {
    expect(normalizeRoleFocus('  Staff-Engineering ')).toBe('staff-engineering');
    expect(normalizeRoleFocus('invalid')).toBeNull();
    expect(normalizeRoleFocus(null)).toBeNull();

    expect(
      appendRoleFocusToUrl('https://gaspar1992.github.io/portfolio/', 'frontend-architecture')
    ).toBe('https://gaspar1992.github.io/portfolio/');
    expect(
      appendRoleFocusToUrl('https://gaspar1992.github.io/portfolio/?lang=es', 'ai-mcp-systems')
    ).toBe('https://gaspar1992.github.io/portfolio/?lang=es&focus=ai-mcp-systems');
  });
});
