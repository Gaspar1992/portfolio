import { ApplicationInitStatus } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import {
  LOCALE_STORAGE_KEY,
  LocaleService,
  SPANISH_UI_COPY_LOADER,
  type UiCopy,
  ViewModeService,
} from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './app';
import { appConfig } from './app.config';
import { ES_UI_COPY } from './core/i18n/ui-copy.es';

describe('appConfig initialization', () => {
  const originalSearch = window.location.search;
  const originalNavigatorLanguage = Object.getOwnPropertyDescriptor(navigator, 'language');

  const setUrlSearch = (search: string): void => {
    const base = `${window.location.pathname}${search}${window.location.hash}`;
    window.history.replaceState({}, '', base);
  };

  const setNavigatorLanguage = (lang: string): void => {
    Object.defineProperty(navigator, 'language', {
      configurable: true,
      value: lang,
    });
  };

  beforeEach(() => {
    vi.spyOn(ViewModeService.prototype, 'initializeCinemaStyles').mockResolvedValue(undefined);
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
    setUrlSearch('');
    setNavigatorLanguage('en-US');
    document.documentElement.lang = 'en';
  });

  afterEach(() => {
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
    setUrlSearch(originalSearch);
    if (originalNavigatorLanguage) {
      Object.defineProperty(navigator, 'language', originalNavigatorLanguage);
    }
    document.documentElement.lang = 'en';
    vi.restoreAllMocks();
  });

  it('completes app initialization without blocking on SPANISH_UI_COPY_LOADER on ?lang=es, paints Spanish shell chrome immediately, and hydrates full Spanish copy in the background', async () => {
    setUrlSearch('?lang=es');

    let resolveSpanish!: (copy: UiCopy) => void;
    const deferredSpanish = new Promise<UiCopy>((resolve) => {
      resolveSpanish = resolve;
    });
    const loaderSpy = vi.fn<() => Promise<UiCopy>>(() => deferredSpanish);

    await TestBed.configureTestingModule({
      imports: [App],
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        ...(appConfig.providers ?? []),
        { provide: SPANISH_UI_COPY_LOADER, useValue: loaderSpy },
      ],
    }).compileComponents();

    const initStatus = TestBed.inject(ApplicationInitStatus);
    await initStatus.donePromise;

    expect(initStatus.done).toBe(true);
    expect(loaderSpy).not.toHaveBeenCalled();

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const localeService = TestBed.inject(LocaleService);
    expect(loaderSpy).toHaveBeenCalledTimes(1);
    expect(localeService.copy().hero.presents).toBe('PRESENTA');
    expect(localeService.copy().about.title).toBe('The Artist');

    const host = fixture.nativeElement as HTMLElement;
    const navLabels = Array.from(host.querySelectorAll('#nav-list a[href^="#"]')).map((el) =>
      el.textContent?.trim()
    );
    expect(navLabels).toEqual([
      'Inicio',
      'Sobre mí',
      'Experiencia',
      'Proyectos',
      'Habilidades',
      'Formación',
      'Certificaciones',
      'Contacto',
    ]);
    const navCvBtn = host.querySelector('[data-testid="nav-cv-link"]');
    expect(navCvBtn?.tagName).toBe('BUTTON');
    expect(navCvBtn?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(navCvBtn?.textContent?.trim()).toBe('Ver y descargar CV');
    expect(host.querySelector('.film-label')?.textContent?.trim()).toBe('PRESENTA');
    const heroCvBtn = host.querySelector('[data-testid="hero-cv-link"]');
    expect(heroCvBtn?.tagName).toBe('BUTTON');
    expect(heroCvBtn?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(heroCvBtn?.textContent?.trim()).toBe('Ver y descargar CV');
    expect(host.querySelector('[data-testid="hero-projects-link"]')?.textContent?.trim()).toContain(
      'Explorar Proyectos'
    );
    expect(host.querySelector('.keyboard-toggle')?.getAttribute('aria-label')).toBe(
      'Mostrar atajos de teclado'
    );

    resolveSpanish(ES_UI_COPY);
    await deferredSpanish;
    await Promise.resolve();

    expect(loaderSpy).toHaveBeenCalledTimes(1);
    expect(localeService.copy().about.title).toBe('Sobre Mí');
    expect(localeService.copy().projects.title).toBe('Proyectos Destacados');
  });

  it('completes English startup without calling SPANISH_UI_COPY_LOADER', async () => {
    const loaderSpy = vi.fn<() => Promise<UiCopy>>();

    await TestBed.configureTestingModule({
      imports: [App],
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        ...(appConfig.providers ?? []),
        { provide: SPANISH_UI_COPY_LOADER, useValue: loaderSpy },
      ],
    }).compileComponents();

    const initStatus = TestBed.inject(ApplicationInitStatus);
    await initStatus.donePromise;

    expect(initStatus.done).toBe(true);
    expect(loaderSpy).not.toHaveBeenCalled();

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.film-label')?.textContent?.trim()).toBe('PRESENTS');
    expect(host.querySelector('#nav-list a[href="#about"]')?.textContent?.trim()).toBe('About');
  });

  it('keeps Spanish shell chrome with English deferred-section fallback when SPANISH_UI_COPY_LOADER rejects', async () => {
    setUrlSearch('?lang=es');
    const loaderSpy = vi.fn<() => Promise<UiCopy>>().mockRejectedValue(new Error('ChunkLoadError'));

    await TestBed.configureTestingModule({
      imports: [App],
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        ...(appConfig.providers ?? []),
        { provide: SPANISH_UI_COPY_LOADER, useValue: loaderSpy },
      ],
    }).compileComponents();

    const initStatus = TestBed.inject(ApplicationInitStatus);
    await expect(initStatus.donePromise).resolves.toBeUndefined();
    expect(initStatus.done).toBe(true);

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const localeService = TestBed.inject(LocaleService);
    await localeService.loadCopy();
    fixture.detectChanges();

    expect(loaderSpy).toHaveBeenCalledTimes(1);

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.film-label')?.textContent?.trim()).toBe('PRESENTA');
    expect(host.querySelector('#nav-list a[href="#about"]')?.textContent?.trim()).toBe('Sobre mí');
    expect(localeService.copy().about.title).toBe('The Artist');
  });
});
