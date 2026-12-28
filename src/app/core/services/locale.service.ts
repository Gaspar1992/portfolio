import { computed, DOCUMENT, effect, Injectable, inject, signal } from '@angular/core';
import { type Locale, UI_COPY, type UiCopy } from '../i18n/ui-copy';

export const LOCALE_STORAGE_KEY = 'portfolio_locale';

function normalizeLocale(value: string | null | undefined): Locale | null {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  if (trimmed === 'es' || trimmed.startsWith('es-')) return 'es';
  if (trimmed === 'en' || trimmed.startsWith('en-')) return 'en';
  return null;
}

@Injectable({
  providedIn: 'root',
})
export class LocaleService {
  private readonly document = inject(DOCUMENT);

  readonly locale = signal<Locale>(this.detectInitialLocale());
  readonly isSpanish = computed(() => this.locale() === 'es');
  readonly intlLocale = computed(() => (this.locale() === 'es' ? 'es-ES' : 'en-US'));
  readonly cvPath = computed(() =>
    this.locale() === 'es' ? 'cv-gaspar-rodriguez-es.pdf' : 'cv-gaspar-rodriguez.pdf'
  );
  readonly copy = computed<UiCopy>(() => UI_COPY[this.locale()]);

  constructor() {
    this.syncDocumentLang(this.locale());
    this.syncUrlLangParam(this.locale());

    effect(() => {
      this.syncDocumentLang(this.locale());
    });
  }

  setLocale(nextLocale: Locale): void {
    this.writeStorage(LOCALE_STORAGE_KEY, nextLocale);
    this.syncUrlLangParam(nextLocale);

    if (this.locale() !== nextLocale) {
      this.locale.set(nextLocale);
    } else {
      this.syncDocumentLang(nextLocale);
    }
  }

  toggleLocale(): void {
    this.setLocale(this.locale() === 'en' ? 'es' : 'en');
  }

  private detectInitialLocale(): Locale {
    const queryLocale = this.readQueryParamLocale();
    if (queryLocale) return queryLocale;

    const storedLocale = normalizeLocale(this.readStorage(LOCALE_STORAGE_KEY));
    if (storedLocale) return storedLocale;

    const navigatorLocale = this.readNavigatorLocale();
    if (navigatorLocale) return navigatorLocale;

    return 'en';
  }

  private readQueryParamLocale(): Locale | null {
    if (typeof window === 'undefined' || !window.location?.search) {
      return null;
    }
    try {
      const params = new URLSearchParams(window.location.search);
      return normalizeLocale(params.get('lang'));
    } catch {
      return null;
    }
  }

  private readNavigatorLocale(): Locale | null {
    if (typeof navigator === 'undefined') {
      return null;
    }
    return normalizeLocale(navigator.language);
  }

  private syncDocumentLang(locale: Locale): void {
    if (this.document?.documentElement) {
      this.document.documentElement.lang = locale;
    }
  }

  private syncUrlLangParam(locale: Locale): void {
    if (
      typeof window === 'undefined' ||
      !window.location?.href ||
      typeof window.history?.replaceState !== 'function'
    ) {
      return;
    }
    try {
      const url = new URL(window.location.href);
      if (locale === 'es') {
        if (url.searchParams.get('lang') === 'es') {
          return;
        }
        url.searchParams.set('lang', 'es');
        window.history.replaceState(window.history.state, '', url.toString());
        return;
      }

      if (url.searchParams.has('lang') && url.searchParams.get('lang') !== 'en') {
        url.searchParams.set('lang', 'en');
        window.history.replaceState(window.history.state, '', url.toString());
      }
    } catch {
      // Ignore history/URL restrictions in non-standard environments
    }
  }

  private readStorage(key: string): string | null {
    try {
      if (
        typeof window !== 'undefined' &&
        window.localStorage &&
        typeof window.localStorage.getItem === 'function'
      ) {
        return window.localStorage.getItem(key);
      }
    } catch {
      // Environments where localStorage is blocked or restricted
    }
    return null;
  }

  private writeStorage(key: string, value: string): void {
    try {
      if (
        typeof window !== 'undefined' &&
        window.localStorage &&
        typeof window.localStorage.setItem === 'function'
      ) {
        window.localStorage.setItem(key, value);
      }
    } catch {
      // Ignore private/restricted storage errors
    }
  }
}
