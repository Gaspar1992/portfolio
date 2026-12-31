import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UiCopy } from '../i18n/ui-copy';
import { EN_UI_COPY } from '../i18n/ui-copy.en';
import { LOCALE_STORAGE_KEY, LocaleService, SPANISH_UI_COPY_LOADER } from './locale.service';

describe('LocaleService', () => {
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

  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

  const createMemoryStorage = (): Storage => {
    const store = new Map<string, string>();
    return {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (key: string) => store.get(key) ?? null,
      key: (index: number) => Array.from(store.keys())[index] ?? null,
      removeItem: (key: string) => {
        store.delete(key);
      },
      setItem: (key: string, value: string) => {
        store.set(key, String(value));
      },
    };
  };

  beforeEach(() => {
    if (typeof globalThis.localStorage?.removeItem !== 'function') {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: createMemoryStorage(),
      });
    }
    localStorage.removeItem(LOCALE_STORAGE_KEY);
    setUrlSearch('');
    setNavigatorLanguage('en-US');
    document.documentElement.lang = 'en';
  });

  afterEach(() => {
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
    if (originalLocalStorage) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    }
    setUrlSearch(originalSearch);
    if (originalNavigatorLanguage) {
      Object.defineProperty(navigator, 'language', originalNavigatorLanguage);
    }
    document.documentElement.lang = 'en';
    vi.restoreAllMocks();
  });

  it('defaults to English when no query param, storage, or Spanish browser language is set without loading Spanish copy', async () => {
    const loaderSpy = vi.fn<() => Promise<UiCopy>>();

    TestBed.configureTestingModule({
      providers: [{ provide: SPANISH_UI_COPY_LOADER, useValue: loaderSpy }],
    });
    const service = TestBed.inject(LocaleService);
    TestBed.flushEffects();

    const loadedCopy = await service.loadCopy();

    expect(service.locale()).toBe('en');
    expect(service.intlLocale()).toBe('en-US');
    expect(service.cvPath()).toBe('cv-gaspar-rodriguez.pdf');
    expect(loadedCopy).toBe(EN_UI_COPY);
    expect(service.copy().hero.presents).toBe('PRESENTS');
    expect(TestBed.inject(DOCUMENT).documentElement.lang).toBe('en');
    expect(loaderSpy).not.toHaveBeenCalled();
  });

  it('serves Spanish shell copy synchronously and reuses the single in-flight request across constructor and loadCopy() on cold Spanish startup', async () => {
    setUrlSearch('?lang=es');
    let resolveSpanish!: (copy: UiCopy) => void;
    const deferredSpanish = new Promise<UiCopy>((resolve) => {
      resolveSpanish = resolve;
    });
    const spanishFixture: UiCopy = {
      ...EN_UI_COPY,
      hero: { ...EN_UI_COPY.hero, presents: 'PRESENTA' },
      about: { ...EN_UI_COPY.about, title: 'Sobre Mí' },
    };
    const loaderSpy = vi.fn<() => Promise<UiCopy>>(() => deferredSpanish);

    TestBed.configureTestingModule({
      providers: [{ provide: SPANISH_UI_COPY_LOADER, useValue: loaderSpy }],
    });
    const service = TestBed.inject(LocaleService);
    const loadPromise = service.loadCopy();

    expect(loaderSpy).toHaveBeenCalledTimes(1);
    expect(service.copy().hero.presents).toBe('PRESENTA');
    expect(service.copy().nav.downloadCv).toBe('Ver y descargar CV');
    expect(service.copy().about.title).toBe(EN_UI_COPY.about.title);

    resolveSpanish(spanishFixture);
    const result = await loadPromise;

    expect(loaderSpy).toHaveBeenCalledTimes(1);
    expect(result.hero.presents).toBe('PRESENTA');
    expect(result.about.title).toBe('Sobre Mí');
    expect(service.copy().hero.presents).toBe('PRESENTA');
    expect(service.copy().about.title).toBe('Sobre Mí');
  });

  it('detects Spanish from navigator.language when no query param or stored preference exists', async () => {
    setNavigatorLanguage('es-ES');

    TestBed.configureTestingModule({});
    const service = TestBed.inject(LocaleService);
    await service.loadCopy();

    expect(service.locale()).toBe('es');
    expect(service.intlLocale()).toBe('es-ES');
    expect(service.cvPath()).toBe('cv-gaspar-rodriguez-es.pdf');
    expect(service.copy().hero.presents).toBe('PRESENTA');
    expect(TestBed.inject(DOCUMENT).documentElement.lang).toBe('es');
  });

  it('prioritizes localStorage over navigator.language', () => {
    setNavigatorLanguage('es-ES');
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en');

    TestBed.configureTestingModule({});
    const service = TestBed.inject(LocaleService);

    expect(service.locale()).toBe('en');
  });

  it('loads Spanish copy when localStorage is set to es', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'es');

    TestBed.configureTestingModule({});
    const service = TestBed.inject(LocaleService);
    await service.loadCopy();

    expect(service.locale()).toBe('es');
    expect(service.copy().hero.presents).toBe('PRESENTA');
  });

  it('prioritizes URL ?lang= query param over localStorage and navigator.language', async () => {
    setNavigatorLanguage('en-US');
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    setUrlSearch('?lang=es');

    TestBed.configureTestingModule({});
    const service = TestBed.inject(LocaleService);
    await service.loadCopy();

    expect(service.locale()).toBe('es');
    expect(service.copy().hero.presents).toBe('PRESENTA');
    expect(TestBed.inject(DOCUMENT).documentElement.lang).toBe('es');
  });

  it('persists locale to localStorage, syncs html lang, and updates URL ?lang= when present', async () => {
    setUrlSearch('?lang=en');

    TestBed.configureTestingModule({});
    const service = TestBed.inject(LocaleService);

    service.setLocale('es');
    TestBed.flushEffects();
    await service.loadCopy();

    expect(service.locale()).toBe('es');
    expect(service.copy().hero.presents).toBe('PRESENTA');
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('es');
    expect(TestBed.inject(DOCUMENT).documentElement.lang).toBe('es');
    expect(new URLSearchParams(window.location.search).get('lang')).toBe('es');
    expect(service.cvPath()).toBe('cv-gaspar-rodriguez-es.pdf');

    service.toggleLocale();
    TestBed.flushEffects();

    expect(service.locale()).toBe('en');
    expect(service.copy().hero.presents).toBe('PRESENTS');
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
    expect(TestBed.inject(DOCUMENT).documentElement.lang).toBe('en');
    expect(new URLSearchParams(window.location.search).get('lang')).toBe('en');
  });

  it('ignores stale Spanish copy resolution when user toggles back to English before chunk resolves', async () => {
    let resolveSpanish!: (copy: UiCopy) => void;
    const deferredSpanish = new Promise<UiCopy>((resolve) => {
      resolveSpanish = resolve;
    });
    const spanishFixture: UiCopy = {
      ...EN_UI_COPY,
      hero: { ...EN_UI_COPY.hero, presents: 'PRESENTA' },
      about: { ...EN_UI_COPY.about, title: 'Sobre Mí' },
    };
    const loaderSpy = vi.fn<() => Promise<UiCopy>>(() => deferredSpanish);

    TestBed.configureTestingModule({
      providers: [{ provide: SPANISH_UI_COPY_LOADER, useValue: loaderSpy }],
    });
    const service = TestBed.inject(LocaleService);

    service.setLocale('es');
    TestBed.flushEffects();
    expect(loaderSpy).toHaveBeenCalledTimes(1);
    expect(service.copy().hero.presents).toBe('PRESENTA');
    expect(service.copy().about.title).toBe(EN_UI_COPY.about.title);

    // Toggle back to English before the Spanish chunk resolves
    service.setLocale('en');
    TestBed.flushEffects();

    resolveSpanish(spanishFixture);
    await deferredSpanish;
    await Promise.resolve();

    expect(service.locale()).toBe('en');
    expect(service.copy().hero.presents).toBe('PRESENTS');
    expect(service.copy().about.title).toBe(EN_UI_COPY.about.title);
  });

  it('keeps Spanish shell chrome with English deferred-section fallback when Spanish chunk fails and allows retry', async () => {
    const spanishFixture: UiCopy = {
      ...EN_UI_COPY,
      hero: { ...EN_UI_COPY.hero, presents: 'PRESENTA' },
      about: { ...EN_UI_COPY.about, title: 'Sobre Mí' },
    };
    const loaderSpy = vi
      .fn<() => Promise<UiCopy>>()
      .mockRejectedValueOnce(new Error('ChunkLoadError'))
      .mockResolvedValueOnce(spanishFixture);

    TestBed.configureTestingModule({
      providers: [{ provide: SPANISH_UI_COPY_LOADER, useValue: loaderSpy }],
    });
    const service = TestBed.inject(LocaleService);

    service.setLocale('es');
    TestBed.flushEffects();
    const firstResult = await service.loadCopy();

    expect(loaderSpy).toHaveBeenCalledTimes(1);
    expect(firstResult.hero.presents).toBe('PRESENTA');
    expect(service.copy().hero.presents).toBe('PRESENTA');
    expect(firstResult.about.title).toBe(EN_UI_COPY.about.title);
    expect(service.copy().about.title).toBe(EN_UI_COPY.about.title);

    // Retry loading Spanish copy after transient failure
    const retryResult = await service.loadCopy();

    expect(loaderSpy).toHaveBeenCalledTimes(2);
    expect(retryResult.hero.presents).toBe('PRESENTA');
    expect(retryResult.about.title).toBe('Sobre Mí');
    expect(service.copy().hero.presents).toBe('PRESENTA');
    expect(service.copy().about.title).toBe('Sobre Mí');
  });

  it('adds ?lang=es when toggling from English on / while preserving other query params and #hash', () => {
    window.history.replaceState({}, '', `${window.location.pathname}?utm_source=linkedin#about`);

    TestBed.configureTestingModule({});
    const service = TestBed.inject(LocaleService);

    expect(service.locale()).toBe('en');
    expect(window.location.search).toBe('?utm_source=linkedin');
    expect(window.location.hash).toBe('#about');

    service.setLocale('es');
    TestBed.flushEffects();

    const paramsEs = new URLSearchParams(window.location.search);
    expect(paramsEs.get('lang')).toBe('es');
    expect(paramsEs.get('utm_source')).toBe('linkedin');
    expect(window.location.hash).toBe('#about');

    service.setLocale('en');
    TestBed.flushEffects();

    const paramsEn = new URLSearchParams(window.location.search);
    expect(paramsEn.get('lang')).toBe('en');
    expect(paramsEn.get('utm_source')).toBe('linkedin');
    expect(window.location.hash).toBe('#about');

    window.history.replaceState({}, '', window.location.pathname);
  });

  it('handles restricted history.replaceState environments without throwing', () => {
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState').mockImplementation(() => {
      throw new DOMException('Blocked by sandbox', 'SecurityError');
    });

    TestBed.configureTestingModule({});
    const service = TestBed.inject(LocaleService);

    expect(() => service.setLocale('es')).not.toThrow();
    expect(service.locale()).toBe('es');
    expect(replaceStateSpy).toHaveBeenCalled();
    replaceStateSpy.mockRestore();
  });

  it('loads Spanish copy via loadCopyForLocale without mutating global locale, document.lang, URL, or localStorage', async () => {
    const spanishFixture: UiCopy = {
      ...EN_UI_COPY,
      playbill: {
        ...EN_UI_COPY.playbill,
        cvFolioKicker: 'Curriculum Vitae — Edición Folio',
      },
    };
    const loaderSpy = vi.fn<() => Promise<UiCopy>>().mockResolvedValue(spanishFixture);

    TestBed.configureTestingModule({
      providers: [{ provide: SPANISH_UI_COPY_LOADER, useValue: loaderSpy }],
    });
    const service = TestBed.inject(LocaleService);
    TestBed.flushEffects();

    expect(service.locale()).toBe('en');
    expect(service.getCachedCopyForLocale('en')).toBe(EN_UI_COPY);
    expect(service.getCachedCopyForLocale('es')).toBeNull();

    const loadedEs = await service.loadCopyForLocale('es');
    expect(loadedEs.playbill.cvFolioKicker).toBe('Curriculum Vitae — Edición Folio');
    expect(service.getCopyForLocale('es').playbill.cvFolioKicker).toBe(
      'Curriculum Vitae — Edición Folio'
    );
    expect(service.getCopyForLocale('en')).toBe(EN_UI_COPY);

    // Global locale state remains completely untouched
    expect(service.locale()).toBe('en');
    expect(service.copy()).toBe(EN_UI_COPY);
    expect(TestBed.inject(DOCUMENT).documentElement.lang).toBe('en');
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBeNull();
    expect(new URLSearchParams(window.location.search).get('lang')).toBeNull();
    expect(loaderSpy).toHaveBeenCalledTimes(1);
  });

  it('rejects loadCopyForLocale("es") when Spanish chunk fails while keeping fallback copy readable', async () => {
    const loaderSpy = vi.fn<() => Promise<UiCopy>>().mockRejectedValue(new Error('ChunkLoadError'));

    TestBed.configureTestingModule({
      providers: [{ provide: SPANISH_UI_COPY_LOADER, useValue: loaderSpy }],
    });
    const service = TestBed.inject(LocaleService);
    TestBed.flushEffects();

    await expect(service.loadCopyForLocale('es')).rejects.toThrow('ChunkLoadError');
    expect(service.locale()).toBe('en');
    const esFallback = service.getCopyForLocale('es');
    expect(esFallback.hero.presents).toBe('PRESENTA');
    expect(esFallback.playbill.cvFolioKicker).toBe('Curriculum Vitae — Edición Folio');
    expect(esFallback.playbill.keySkillsHeading).toBe('Competencias clave');
    expect(esFallback.playbill.featuredProjectsHeading).toBe('Proyectos destacados');
    expect(esFallback.playbill.experienceHighlightsHeading).toBe('Trayectoria reciente');
    expect(esFallback.playbill.verifiedSourceNote).toContain('datos verificados del portafolio');
  });
});
