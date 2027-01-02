import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  LOCALE_STORAGE_KEY,
  LocaleService,
  PrintLifecycleService,
  type ProfileProjectDecision,
  type ProfileProjectLayer,
} from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectAdrPanelComponent } from './project-adr-panel.component';

describe('ProjectAdrPanelComponent', () => {
  let fixture: ComponentFixture<ProjectAdrPanelComponent>;
  let component: ProjectAdrPanelComponent;
  let localeService: LocaleService;

  const decisions: ProfileProjectDecision[] = [
    {
      id: 'adr-01',
      layerId: 'layer-1',
      code: 'ADR-01',
      title: 'Thin Main Thread Facade',
      context: 'Keep UI thread responsive.',
      decision: 'Expose a typed facade on the main thread.',
      tradeoff: 'Requires serialization boundary.',
      alternatives: ['Run inline on main thread'],
      evidence: 'Verified in unit specs.',
      evidenceUrl: 'https://github.com/Gaspar1992/angular-helpers',
    },
    {
      id: 'adr-02',
      layerId: 'layer-2',
      code: 'ADR-02',
      title: 'Web Worker ReDoS Sandbox',
      context: 'Untrusted regexes can freeze the tab.',
      decision: 'Execute regexes in a cancellable Web Worker.',
      tradeoff: 'Adds worker bootstrap latency.',
      alternatives: ['Timeout on main thread'],
      evidence: 'Verified with abort benchmarks.',
    },
    {
      id: 'adr-03',
      layerId: 'layer-3',
      code: 'ADR-03',
      title: 'Structured SafeResult Contract',
      context: 'Callers need predictable error envelopes.',
      decision: 'Return typed discriminated unions instead of throwing.',
      tradeoff: 'Slightly more verbose call sites.',
      alternatives: ['Uncaught exceptions'],
      evidence: 'Verified across public API.',
    },
  ];

  const layer2: ProfileProjectLayer = {
    id: 'layer-2',
    order: 2,
    code: '02',
    title: 'WEB WORKER SANDBOX',
    subtitle: 'Off-Thread Execution',
    decisionId: 'adr-02',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectAdrPanelComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ProjectAdrPanelComponent);
    component = fixture.componentInstance;
    localeService = TestBed.inject(LocaleService);
    localeService.setLocale('en');
  });

  afterEach(() => {
    localeService.setLocale('en');
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
  });

  it('should render segmented ADR tablist, active state, counter, and copy link button', () => {
    fixture.componentRef.setInput('decision', decisions[1]);
    fixture.componentRef.setInput('decisions', decisions);
    fixture.componentRef.setInput('layer', layer2);
    fixture.componentRef.setInput('copySectionId', 'projects/angular-helpers');
    fixture.componentRef.setInput('copyHashParams', { layer: 'layer-2', adr: 'ADR-02' });
    fixture.componentRef.setInput('copyLabel', 'Angular-helpers · ADR-02');
    fixture.componentRef.setInput('copyButtonTestId', 'project-adr-copy-link');
    fixture.detectChanges();

    const tablist = fixture.nativeElement.querySelector(
      '[data-testid="adr-tablist"]'
    ) as HTMLElement | null;
    expect(tablist).toBeTruthy();
    expect(tablist?.getAttribute('role')).toBe('tablist');
    expect(tablist?.getAttribute('aria-label')).toBe('Architecture decisions');

    const tabs: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="adr-tab"]')
    );
    expect(tabs.length).toBe(3);
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(['ADR-01', 'ADR-02', 'ADR-03']);

    expect(tabs[0].getAttribute('role')).toBe('tab');
    expect(tabs[0].getAttribute('aria-selected')).toBe('false');
    expect(tabs[0].getAttribute('tabindex')).toBe('-1');
    expect(tabs[0].getAttribute('aria-controls')).toBeNull();
    expect(tabs[0].getAttribute('aria-label')).toBe('ADR-01: Thin Main Thread Facade');

    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].getAttribute('tabindex')).toBe('0');
    expect(tabs[1].classList.contains('active')).toBe(true);
    expect(tabs[1].getAttribute('aria-controls')).toBe('adr-panel-content-adr-02');
    expect(tabs[1].getAttribute('aria-label')).toBe('ADR-02: Web Worker ReDoS Sandbox');

    expect(tabs[2].getAttribute('aria-selected')).toBe('false');
    expect(tabs[2].getAttribute('tabindex')).toBe('-1');
    expect(tabs[2].getAttribute('aria-label')).toBe('ADR-03: Structured SafeResult Contract');

    const details = fixture.nativeElement.querySelector(
      '[data-testid="adr-details"]'
    ) as HTMLElement | null;
    expect(details).toBeTruthy();
    expect(details?.getAttribute('aria-live')).toBeNull();
    expect(details?.getAttribute('aria-atomic')).toBeNull();

    const status = fixture.nativeElement.querySelector(
      '[data-testid="adr-status"]'
    ) as HTMLElement | null;
    expect(status).toBeTruthy();
    expect(status?.classList.contains('sr-only')).toBe(true);
    expect(status?.getAttribute('role')).toBe('status');
    expect(status?.getAttribute('aria-live')).toBe('polite');
    expect(status?.getAttribute('aria-atomic')).toBe('true');
    expect(status?.textContent?.trim()).toBe('');

    const counter = fixture.nativeElement.querySelector(
      '[data-testid="adr-counter"]'
    ) as HTMLElement | null;
    expect(counter?.textContent).toContain('2 / 3');
    expect(counter?.querySelector('.sr-only')?.textContent?.trim()).toBe('Decision 2 of 3');

    const copyBtn = fixture.nativeElement.querySelector(
      '[data-testid="project-adr-copy-link"]'
    ) as HTMLButtonElement | null;
    expect(copyBtn).toBeTruthy();
    expect(copyBtn?.getAttribute('aria-label')).toBe('Copy link to Angular-helpers · ADR-02');
  });

  it('should omit segmented tablist and counter when only one decision is provided', () => {
    fixture.componentRef.setInput('decision', decisions[0]);
    fixture.componentRef.setInput('decisions', [decisions[0]]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="adr-tablist"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="adr-counter"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="adr-status"]')).toBeNull();
  });

  it('should emit decisionSelected on tab click and support ArrowRight, ArrowLeft, Home, and End keys', async () => {
    const emitted: ProfileProjectDecision[] = [];
    component.decisionSelected.subscribe((item) => emitted.push(item));

    fixture.componentRef.setInput('decision', decisions[1]);
    fixture.componentRef.setInput('decisions', decisions);
    fixture.detectChanges();

    const tabs: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="adr-tab"]')
    );

    tabs[0].click();
    fixture.detectChanges();
    expect(emitted[0]?.id).toBe('adr-01');
    const status = fixture.nativeElement.querySelector(
      '[data-testid="adr-status"]'
    ) as HTMLElement | null;
    expect(status?.textContent?.trim()).toBe('ADR-01: Thin Main Thread Facade. Decision 1 of 3');

    const dispatchKey = (el: HTMLElement, key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      const stopSpy = vi.spyOn(event, 'stopPropagation');
      el.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(stopSpy).toHaveBeenCalled();
    };

    const focusSpies = tabs.map((tab) => vi.spyOn(tab, 'focus'));

    dispatchKey(tabs[1], 'ArrowRight');
    await Promise.resolve();
    fixture.detectChanges();
    expect(emitted[1]?.id).toBe('adr-03');
    expect(focusSpies[2]).toHaveBeenCalled();
    expect(status?.textContent?.trim()).toBe(
      'ADR-03: Structured SafeResult Contract. Decision 3 of 3'
    );

    dispatchKey(tabs[2], 'ArrowRight');
    await Promise.resolve();
    expect(emitted[2]?.id).toBe('adr-01');
    expect(focusSpies[0]).toHaveBeenCalled();

    dispatchKey(tabs[0], 'ArrowLeft');
    await Promise.resolve();
    expect(emitted[3]?.id).toBe('adr-03');

    dispatchKey(tabs[2], 'Home');
    await Promise.resolve();
    expect(emitted[4]?.id).toBe('adr-01');

    dispatchKey(tabs[0], 'End');
    await Promise.resolve();
    expect(emitted[5]?.id).toBe('adr-03');
  });

  it('should localize tablist and counter accessibility labels in Spanish', async () => {
    fixture.componentRef.setInput('decision', decisions[1]);
    fixture.componentRef.setInput('decisions', decisions);
    fixture.detectChanges();

    localeService.setLocale('es');
    await localeService.loadCopy();
    fixture.detectChanges();

    const tablist = fixture.nativeElement.querySelector(
      '[data-testid="adr-tablist"]'
    ) as HTMLElement | null;
    expect(tablist?.getAttribute('aria-label')).toBe('Decisiones de arquitectura');

    const counterSr = fixture.nativeElement.querySelector(
      '[data-testid="adr-counter"] .sr-only'
    ) as HTMLElement | null;
    expect(counterSr?.textContent?.trim()).toBe('Decisión 2 de 3');

    const tabs: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="adr-tab"]')
    );
    tabs[0].click();
    fixture.detectChanges();

    const status = fixture.nativeElement.querySelector(
      '[data-testid="adr-status"]'
    ) as HTMLElement | null;
    expect(status?.textContent?.trim()).toBe('ADR-01: Thin Main Thread Facade. Decisión 1 de 3');
  });

  it('should expand all ADRs in order without tabpanel ARIA bindings in print mode and render print-only evidence URLs', () => {
    fixture.componentRef.setInput('decision', decisions[1]);
    fixture.componentRef.setInput('decisions', decisions);
    fixture.componentRef.setInput('layer', layer2);
    fixture.componentRef.setInput('isPrinting', true);
    fixture.detectChanges();

    const panel = fixture.nativeElement.querySelector(
      '[data-testid="adr-panel"]'
    ) as HTMLElement | null;
    expect(panel?.classList.contains('adr-panel--printing')).toBe(true);

    const bodies = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="adr-body"]')
    ) as HTMLElement[];
    expect(bodies).toHaveLength(3);

    const titles = bodies.map((body) =>
      body.querySelector('[data-testid="adr-title"]')?.textContent?.trim()
    );
    expect(titles).toEqual([
      'ADR-01 · Thin Main Thread Facade',
      'ADR-02 · Web Worker ReDoS Sandbox',
      'ADR-03 · Structured SafeResult Contract',
    ]);

    for (const body of bodies) {
      expect(body.getAttribute('role')).toBeNull();
      expect(body.getAttribute('aria-labelledby')).toBeNull();
      expect(body.getAttribute('id')).toBeNull();
      const details = body.querySelector('[data-testid="adr-details"]');
      expect(details?.getAttribute('aria-live')).toBeNull();
      expect(details?.getAttribute('aria-atomic')).toBeNull();
    }

    const printUrls = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="adr-evidence-print-url"]')
    ) as HTMLElement[];
    expect(printUrls).toHaveLength(1);
    expect(printUrls[0].classList.contains('print-only')).toBe(true);
    expect(printUrls[0].textContent?.trim()).toBe('https://github.com/Gaspar1992/angular-helpers');

    // Exiting print mode restores single active tabpanel and ARIA bindings
    fixture.componentRef.setInput('isPrinting', false);
    fixture.detectChanges();

    const restoredBodies = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="adr-body"]')
    ) as HTMLElement[];
    expect(restoredBodies).toHaveLength(1);
    expect(restoredBodies[0].getAttribute('role')).toBe('tabpanel');
    expect(restoredBodies[0].getAttribute('aria-labelledby')).toBe('adr-panel-tab-adr-02');
    expect(restoredBodies[0].getAttribute('id')).toBe('adr-panel-content-adr-02');
    expect(restoredBodies[0].querySelector('[data-testid="adr-title"]')?.textContent?.trim()).toBe(
      'ADR-02 · Web Worker ReDoS Sandbox'
    );
  });

  it('should react to PrintLifecycleService.isPrinting when isPrinting input is not bound', async () => {
    TestBed.resetTestingModule();
    const isPrintingSignal = signal(false);
    await TestBed.configureTestingModule({
      imports: [ProjectAdrPanelComponent],
      providers: [{ provide: PrintLifecycleService, useValue: { isPrinting: isPrintingSignal } }],
    }).compileComponents();

    const localFixture = TestBed.createComponent(ProjectAdrPanelComponent);
    localFixture.componentRef.setInput('decision', decisions[0]);
    localFixture.componentRef.setInput('decisions', decisions);
    localFixture.detectChanges();

    expect(localFixture.nativeElement.querySelectorAll('[data-testid="adr-body"]').length).toBe(1);

    isPrintingSignal.set(true);
    localFixture.detectChanges();
    expect(localFixture.nativeElement.querySelectorAll('[data-testid="adr-body"]').length).toBe(3);

    isPrintingSignal.set(false);
    localFixture.detectChanges();
    expect(localFixture.nativeElement.querySelectorAll('[data-testid="adr-body"]').length).toBe(1);
  });
});
