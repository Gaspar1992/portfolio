import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { PlaybillDossierService } from './playbill-dossier.service';

describe('PlaybillDossierService', () => {
  afterEach(() => {
    window.history.replaceState({}, '', window.location.pathname);
  });

  it('opens, updates tab and role focus, tracks trigger element, and closes cleanly', () => {
    const service = TestBed.inject(PlaybillDossierService);
    const trigger = document.createElement('button');

    expect(service.isOpen()).toBe(false);
    expect(service.hasOpened()).toBe(false);
    expect(service.activeTab()).toBe('brief');
    expect(service.roleFocus()).toBe('frontend-architecture');

    service.open({ tab: 'cv', roleFocus: 'ai-mcp-systems', trigger });

    expect(service.isOpen()).toBe(true);
    expect(service.hasOpened()).toBe(true);
    expect(service.activeTab()).toBe('cv');
    expect(service.roleFocus()).toBe('ai-mcp-systems');
    expect(service.triggerElement()).toBe(trigger);

    service.setTab('brief');
    service.setRoleFocus('staff-engineering');
    expect(service.activeTab()).toBe('brief');
    expect(service.roleFocus()).toBe('staff-engineering');

    service.close();
    expect(service.isOpen()).toBe(false);
    expect(service.hasOpened()).toBe(true);
  });
});
