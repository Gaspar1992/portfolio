import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOCALE_STORAGE_KEY, LocaleService } from './locale.service';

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

  it('defaults to English when no query param, storage, or Spanish browser language is set', () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(LocaleService);

    expect(service.locale()).toBe('en');
    expect(service.intlLocale()).toBe('en-US');
    expect(service.cvPath()).toBe('cv-gaspar-rodriguez.pdf');
    expect(service.copy().hero.presents).toBe('PRESENTS');
    expect(TestBed.inject(DOCUMENT).documentElement.lang).toBe('en');
  });

  it('detects Spanish from navigator.language when no query param or stored preference exists', () => {
    setNavigatorLanguage('es-ES');

    TestBed.configureTestingModule({});
    const service = TestBed.inject(LocaleService);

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

  it('prioritizes URL ?lang= query param over localStorage and navigator.language', () => {
    setNavigatorLanguage('en-US');
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    setUrlSearch('?lang=es');

    TestBed.configureTestingModule({});
    const service = TestBed.inject(LocaleService);

    expect(service.locale()).toBe('es');
    expect(TestBed.inject(DOCUMENT).documentElement.lang).toBe('es');
  });

  it('persists locale to localStorage, syncs html lang, and updates URL ?lang= when present', () => {
    setUrlSearch('?lang=en');

    TestBed.configureTestingModule({});
    const service = TestBed.inject(LocaleService);

    service.setLocale('es');
    TestBed.flushEffects();

    expect(service.locale()).toBe('es');
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('es');
    expect(TestBed.inject(DOCUMENT).documentElement.lang).toBe('es');
    expect(new URLSearchParams(window.location.search).get('lang')).toBe('es');
    expect(service.cvPath()).toBe('cv-gaspar-rodriguez-es.pdf');

    service.toggleLocale();
    TestBed.flushEffects();

    expect(service.locale()).toBe('en');
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
    expect(TestBed.inject(DOCUMENT).documentElement.lang).toBe('en');
    expect(new URLSearchParams(window.location.search).get('lang')).toBe('en');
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
});
