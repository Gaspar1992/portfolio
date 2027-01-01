import {
  computed,
  DOCUMENT,
  effect,
  Injectable,
  InjectionToken,
  inject,
  signal,
  untracked,
} from '@angular/core';
import type { Locale, UiCopy } from '../i18n/ui-copy';
import { EN_UI_COPY } from '../i18n/ui-copy.en';
import { ES_UI_SHELL_COPY } from '../i18n/ui-copy-shell.es';

export const LOCALE_STORAGE_KEY = 'portfolio_locale';

const ES_UI_SHELL_FALLBACK: UiCopy = {
  ...EN_UI_COPY,
  ...ES_UI_SHELL_COPY,
  contact: {
    ...EN_UI_COPY.contact,
    ...ES_UI_SHELL_COPY.contact,
  },
  playbill: {
    ...EN_UI_COPY.playbill,
    ...ES_UI_SHELL_COPY.playbill,
  },
  keyboardShortcuts: {
    ...EN_UI_COPY.keyboardShortcuts,
    ...ES_UI_SHELL_COPY.keyboardShortcuts,
  },
  reelIndex: {
    ...EN_UI_COPY.reelIndex,
    ...ES_UI_SHELL_COPY.reelIndex,
  },
};

let cachedSpanishUiCopy: UiCopy | null = null;
let spanishUiCopyPromise: Promise<UiCopy> | null = null;

async function loadSpanishUiCopy(): Promise<UiCopy> {
  if (cachedSpanishUiCopy) {
    return cachedSpanishUiCopy;
  }
  if (!spanishUiCopyPromise) {
    spanishUiCopyPromise = import('../i18n/ui-copy.es')
      .then((module) => {
        cachedSpanishUiCopy = module.ES_UI_COPY;
        return cachedSpanishUiCopy;
      })
      .catch((error) => {
        spanishUiCopyPromise = null;
        throw error;
      });
  }
  return spanishUiCopyPromise;
}

export const SPANISH_UI_COPY_LOADER = new InjectionToken<() => Promise<UiCopy>>(
  'SPANISH_UI_COPY_LOADER',
  {
    providedIn: 'root',
    factory: () => loadSpanishUiCopy,
  }
);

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
  private readonly spanishCopyLoader = inject(SPANISH_UI_COPY_LOADER);
  private readonly spanishCopy = signal<UiCopy | null>(
    this.spanishCopyLoader === loadSpanishUiCopy ? cachedSpanishUiCopy : null
  );
  private inFlightSpanishCopy: Promise<UiCopy> | null = null;

  readonly locale = signal<Locale>(this.detectInitialLocale());
  readonly isSpanish = computed(() => this.locale() === 'es');
  readonly intlLocale = computed(() => (this.locale() === 'es' ? 'es-ES' : 'en-US'));
  readonly cvPath = computed(() =>
    this.locale() === 'es' ? 'cv-gaspar-rodriguez-es.pdf' : 'cv-gaspar-rodriguez.pdf'
  );
  readonly copy = computed<UiCopy>(() =>
    this.locale() === 'es' ? (this.spanishCopy() ?? ES_UI_SHELL_FALLBACK) : EN_UI_COPY
  );

  constructor() {
    this.syncDocumentLang(this.locale());
    this.syncUrlLangParam(this.locale());
    if (this.locale() === 'es') {
      void this.requestSpanishCopy();
    }

    effect(() => {
      const activeLocale = this.locale();
      this.syncDocumentLang(activeLocale);
      if (activeLocale === 'es') {
        untracked(() => {
          void this.requestSpanishCopy();
        });
      }
    });
  }

  setLocale(nextLocale: Locale): void {
    this.writeStorage(LOCALE_STORAGE_KEY, nextLocale);
    this.syncUrlLangParam(nextLocale);

    if (this.locale() !== nextLocale) {
      this.locale.set(nextLocale);
    } else {
      this.syncDocumentLang(nextLocale);
      if (nextLocale === 'es' && !this.spanishCopy()) {
        void this.requestSpanishCopy();
      }
    }
  }

  toggleLocale(): void {
    this.setLocale(this.locale() === 'en' ? 'es' : 'en');
  }

  async loadCopy(): Promise<UiCopy> {
    if (this.locale() === 'es') {
      return this.requestSpanishCopy();
    }
    return EN_UI_COPY;
  }

  getCopyForLocale(locale: Locale): UiCopy {
    if (locale === 'es') {
      return (
        this.spanishCopy() ??
        (this.spanishCopyLoader === loadSpanishUiCopy ? cachedSpanishUiCopy : null) ??
        ES_UI_SHELL_FALLBACK
      );
    }
    return EN_UI_COPY;
  }

  getCachedCopyForLocale(locale: Locale): UiCopy | null {
    if (locale === 'en') {
      return EN_UI_COPY;
    }
    return (
      this.spanishCopy() ??
      (this.spanishCopyLoader === loadSpanishUiCopy ? cachedSpanishUiCopy : null)
    );
  }

  async loadCopyForLocale(locale: Locale): Promise<UiCopy> {
    if (locale === 'en') {
      return EN_UI_COPY;
    }
    return this.loadRawSpanishCopy();
  }

  private loadRawSpanishCopy(): Promise<UiCopy> {
    const existing = this.spanishCopy();
    if (existing) {
      return Promise.resolve(existing);
    }
    if (this.spanishCopyLoader === loadSpanishUiCopy && cachedSpanishUiCopy) {
      this.spanishCopy.set(cachedSpanishUiCopy);
      return Promise.resolve(cachedSpanishUiCopy);
    }
    if (!this.inFlightSpanishCopy) {
      this.inFlightSpanishCopy = this.spanishCopyLoader()
        .then((spanishUiCopy) => {
          this.spanishCopy.set(spanishUiCopy);
          return spanishUiCopy;
        })
        .finally(() => {
          this.inFlightSpanishCopy = null;
        });
    }
    return this.inFlightSpanishCopy;
  }

  private requestSpanishCopy(): Promise<UiCopy> {
    return this.loadRawSpanishCopy()
      .then(() => this.copy())
      .catch(() => {
        // Keep Spanish shell chrome with English deferred-section fallback if the dynamic chunk fails
        return this.copy();
      });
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
