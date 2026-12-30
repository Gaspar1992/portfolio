import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { LOCALE_STORAGE_KEY, LocaleService } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SectionAsyncStateComponent } from './section-async-state.component';

describe('SectionAsyncStateComponent', () => {
  let fixture: ComponentFixture<SectionAsyncStateComponent>;
  let localeService: LocaleService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SectionAsyncStateComponent],
    }).compileComponents();

    localeService = TestBed.inject(LocaleService);
    fixture = TestBed.createComponent(SectionAsyncStateComponent);
  });

  afterEach(() => {
    localeService.setLocale('en');
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
  });

  it('should render persistent polite status live region without aria-busy and announce loading transitions', () => {
    fixture.componentRef.setInput('mode', 'idle');
    fixture.componentRef.setInput('sectionTitle', 'Featured Productions');
    fixture.detectChanges();

    const statusRegion = fixture.nativeElement.querySelector(
      '[data-testid="section-status-region"]'
    ) as HTMLElement | null;
    expect(statusRegion).toBeTruthy();
    expect(statusRegion?.getAttribute('role')).toBe('status');
    expect(statusRegion?.getAttribute('aria-live')).toBe('polite');
    expect(statusRegion?.getAttribute('aria-atomic')).toBe('true');
    expect(statusRegion?.hasAttribute('aria-busy')).toBe(false);
    expect(statusRegion?.classList.contains('sr-only')).toBe(true);
    expect(statusRegion?.textContent?.trim()).toBe('');
    expect(fixture.nativeElement.querySelector('[data-testid="section-loading-state"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="section-error-card"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="locale-switch-error-banner"]')
    ).toBeNull();

    fixture.componentRef.setInput('mode', 'loading');
    fixture.detectChanges();

    const loadingEl = fixture.nativeElement.querySelector(
      '[data-testid="section-loading-state"]'
    ) as HTMLElement | null;
    expect(loadingEl).toBeTruthy();
    expect(loadingEl?.hasAttribute('aria-busy')).toBe(false);
    expect(loadingEl?.hasAttribute('role')).toBe(false);
    expect(loadingEl?.hasAttribute('aria-live')).toBe(false);
    expect(statusRegion?.textContent?.trim()).toBe('Loading Featured Productions');

    fixture.componentRef.setInput('mode', 'idle');
    fixture.detectChanges();
    expect(statusRegion?.textContent?.trim()).toBe('');
    expect(fixture.nativeElement.querySelector('[data-testid="section-loading-state"]')).toBeNull();

    fixture.componentRef.setInput('mode', 'error');
    fixture.detectChanges();
    expect(statusRegion?.textContent?.trim()).toBe('');
  });

  it('should transfer focus to focusTargetId before emitting retry in error mode', () => {
    const heading = document.createElement('h2');
    heading.id = 'projects-title';
    heading.textContent = 'Featured Productions';
    document.body.appendChild(heading);

    try {
      const focusSpy = vi.spyOn(heading, 'focus');
      let activeElementDuringEmit: Element | null = null;
      const retrySpy = vi.fn(() => {
        activeElementDuringEmit = document.activeElement;
      });

      fixture.componentInstance.retry.subscribe(retrySpy);
      fixture.componentRef.setInput('mode', 'error');
      fixture.componentRef.setInput('sectionTitle', 'Featured Productions');
      fixture.componentRef.setInput('focusTargetId', 'projects-title');
      fixture.detectChanges();

      const retryBtn = fixture.nativeElement.querySelector(
        '[data-testid="section-retry-btn"]'
      ) as HTMLButtonElement | null;
      retryBtn?.click();

      expect(heading.getAttribute('tabindex')).toBe('-1');
      expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
      expect(activeElementDuringEmit).toBe(heading);
      expect(document.activeElement).toBe(heading);
      expect(retrySpy).toHaveBeenCalledTimes(1);
    } finally {
      heading.remove();
    }
  });

  it('should transfer focus to focusTargetId and announce loading when retrying from locale-error mode', () => {
    const heading = document.createElement('h2');
    heading.id = 'about-title';
    heading.textContent = 'About Me';
    document.body.appendChild(heading);

    try {
      let activeElementDuringEmit: Element | null = null;
      const retrySpy = vi.fn(() => {
        activeElementDuringEmit = document.activeElement;
        fixture.componentRef.setInput('mode', 'idle');
        fixture.componentRef.setInput('retrying', true);
      });

      fixture.componentInstance.retry.subscribe(retrySpy);
      fixture.componentRef.setInput('mode', 'locale-error');
      fixture.componentRef.setInput('sectionTitle', 'About Me');
      fixture.componentRef.setInput('focusTargetId', 'about-title');
      fixture.detectChanges();

      const retryBtn = fixture.nativeElement.querySelector(
        '[data-testid="locale-switch-retry-btn"]'
      ) as HTMLButtonElement | null;
      retryBtn?.click();
      fixture.detectChanges();

      const statusRegion = fixture.nativeElement.querySelector(
        '[data-testid="section-status-region"]'
      ) as HTMLElement | null;

      expect(activeElementDuringEmit).toBe(heading);
      expect(document.activeElement).toBe(heading);
      expect(statusRegion?.textContent?.trim()).toBe('Loading About Me');

      fixture.componentRef.setInput('retrying', false);
      TestBed.flushEffects();
      fixture.detectChanges();
      expect(statusRegion?.textContent?.trim()).toBe('');
    } finally {
      heading.remove();
    }
  });

  it('should render retryable Art Deco error card with role="alert" and emit retry on click', () => {
    const retrySpy = vi.fn();
    fixture.componentInstance.retry.subscribe(retrySpy);
    fixture.componentRef.setInput('mode', 'error');
    fixture.componentRef.setInput('sectionTitle', 'Featured Productions');
    fixture.detectChanges();

    const errorCard = fixture.nativeElement.querySelector(
      '[data-testid="section-error-card"]'
    ) as HTMLElement | null;
    const retryBtn = fixture.nativeElement.querySelector(
      '[data-testid="section-retry-btn"]'
    ) as HTMLButtonElement | null;
    const reloadBtn = fixture.nativeElement.querySelector(
      '[data-testid="section-reload-btn"]'
    ) as HTMLButtonElement | null;

    expect(errorCard).toBeTruthy();
    expect(errorCard?.getAttribute('role')).toBe('alert');
    expect(errorCard?.textContent).toContain('Unable to load Featured Productions');
    expect(retryBtn?.textContent?.trim()).toBe('Retry Loading');
    expect(reloadBtn?.textContent?.trim()).toBe('Reload page');

    retryBtn?.click();
    expect(retrySpy).toHaveBeenCalledTimes(1);
  });

  it('should render Spanish inline locale-switch retry banner and emit retry on click', async () => {
    const retrySpy = vi.fn();
    fixture.componentInstance.retry.subscribe(retrySpy);
    fixture.componentRef.setInput('mode', 'locale-error');
    fixture.componentRef.setInput('sectionTitle', 'Proyectos Destacados');
    localeService.setLocale('es');
    TestBed.flushEffects();

    await vi.waitFor(() => {
      fixture.detectChanges();
      const banner = fixture.nativeElement.querySelector(
        '[data-testid="locale-switch-error-banner"]'
      ) as HTMLElement | null;
      expect(banner?.textContent).toContain('No se pudieron cargar los detalles en español');
    });

    const banner = fixture.nativeElement.querySelector(
      '[data-testid="locale-switch-error-banner"]'
    ) as HTMLElement | null;
    const retryBtn = fixture.nativeElement.querySelector(
      '[data-testid="locale-switch-retry-btn"]'
    ) as HTMLButtonElement | null;

    expect(banner).toBeTruthy();
    expect(banner?.getAttribute('role')).toBe('alert');
    expect(retryBtn?.textContent?.trim()).toBe('Reintentar');

    retryBtn?.click();
    expect(retrySpy).toHaveBeenCalledTimes(1);
  });
});
