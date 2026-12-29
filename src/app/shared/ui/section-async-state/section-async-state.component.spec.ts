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

  it('should render framed loading placeholder with aria-busy and localized announcement', () => {
    fixture.componentRef.setInput('mode', 'loading');
    fixture.componentRef.setInput('sectionTitle', 'Featured Productions');
    fixture.detectChanges();

    const loadingEl = fixture.nativeElement.querySelector(
      '[data-testid="section-loading-state"]'
    ) as HTMLElement | null;
    expect(loadingEl).toBeTruthy();
    expect(loadingEl?.getAttribute('aria-busy')).toBe('true');
    expect(loadingEl?.getAttribute('role')).toBe('status');
    expect(loadingEl?.textContent).toContain('Loading Featured Productions');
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
