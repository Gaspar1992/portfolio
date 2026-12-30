/**
 * Servicio para consumir los datos del perfil sincronizados desde LinkedIn.
 * Solo el resumen ligero multi-idioma (profile.shell.generated.json) se importa
 * estáticamente para el render inicial síncrono (hero, prueba social, metadatos,
 * footer y brief de recruiter). Los perfiles completos en inglés
 * (profile.generated.json) y español (profile.generated.es.json) se cargan
 * dinámicamente por idioma bajo demanda (cero Zod y cero merge en runtime).
 */

import {
  computed,
  effect,
  Injectable,
  InjectionToken,
  inject,
  signal,
  untracked,
} from '@angular/core';
import generatedProfileShell from '../../../assets/data/profile.shell.generated.json';
import type { Locale } from '../i18n/ui-copy';
import type { LinkedInProfile, ProfileShell, ProfileShellBundle } from '../schemas/profile.schema';
import { LocaleService } from './locale.service';

export type {
  LinkedInProfile,
  ProfileCertification,
  ProfileContactInfo,
  ProfileEducation,
  ProfileExperience,
  ProfileHonor,
  ProfileLanguage,
  ProfileLocation,
  ProfileMeta,
  ProfileProject,
  ProfileShell,
  ProfileShellBundle,
  ProfileSkill,
} from '../schemas/profile.schema';

export type ProfileLocaleLoader = (locale: Locale) => Promise<LinkedInProfile>;

const profileShellBundle = generatedProfileShell as unknown as ProfileShellBundle;

const cachedProfiles: Partial<Record<Locale, LinkedInProfile>> = {};
const profilePromises: Partial<Record<Locale, Promise<LinkedInProfile>>> = {};

async function loadLocaleProfileData(locale: Locale): Promise<LinkedInProfile> {
  const cached = cachedProfiles[locale];
  if (cached) {
    return cached;
  }

  let pending = profilePromises[locale];
  if (!pending) {
    const loader =
      locale === 'es'
        ? import('../../../assets/data/profile.generated.es.json')
        : import('../../../assets/data/profile.generated.json');

    pending = loader
      .then((module) => {
        const data = (module.default ?? module) as unknown as LinkedInProfile;
        cachedProfiles[locale] = data;
        return data;
      })
      .catch((error) => {
        delete profilePromises[locale];
        throw error;
      });

    profilePromises[locale] = pending;
  }

  return pending;
}

export const PROFILE_LOCALE_LOADER = new InjectionToken<ProfileLocaleLoader>(
  'PROFILE_LOCALE_LOADER',
  {
    providedIn: 'root',
    factory: () => loadLocaleProfileData,
  }
);

function normalizeLoadError(error: unknown, locale: Locale): Error {
  if (error instanceof Error) {
    return error;
  }
  const message =
    typeof error === 'string' && error.trim().length > 0
      ? error
      : `Failed to load profile chunk for locale "${locale}"`;
  return new Error(message);
}

@Injectable({
  providedIn: 'root',
})
export class ProfileService {
  private readonly localeService = inject(LocaleService);
  private readonly localeLoader = inject(PROFILE_LOCALE_LOADER);
  private fullProfileRequested = false;
  private lastEffectLocale: Locale = this.localeService.locale();
  private readonly localeErrors = signal<Partial<Record<Locale, Error>>>({});
  private readonly instanceProfileCache: Partial<Record<Locale, LinkedInProfile>> = {};
  private readonly inFlightLocaleProfiles: Partial<Record<Locale, Promise<LinkedInProfile>>> = {};

  readonly shell = computed<ProfileShell>(
    () => profileShellBundle[this.localeService.locale()] ?? profileShellBundle.en
  );
  readonly profile = signal<LinkedInProfile | null>(null);
  readonly loadedLocale = signal<Locale | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly error = computed<Error | null>(
    () => this.localeErrors()[this.localeService.locale()] ?? null
  );
  readonly localeSwitchError = computed<Error | null>(() => {
    const activeError = this.error();
    if (!activeError) {
      return null;
    }
    const currentProfile = this.profile();
    const currentLoadedLocale = this.loadedLocale();
    if (
      currentProfile !== null &&
      currentLoadedLocale !== null &&
      currentLoadedLocale !== this.localeService.locale()
    ) {
      return activeError;
    }
    return null;
  });

  constructor() {
    effect(() => {
      const targetLocale = this.localeService.locale();
      const previousLocale = this.lastEffectLocale;
      this.lastEffectLocale = targetLocale;
      if (previousLocale === targetLocale) {
        return;
      }

      untracked(() => {
        if (!this.fullProfileRequested) {
          return;
        }
        if (targetLocale === this.loadedLocale() && this.profile() !== null) {
          return;
        }

        this.requestFullProfile();
      });
    });
  }

  /**
   * Solicita la carga del perfil completo capturando cualquier fallo de red/chunk
   * para evitar promesas rechazadas sin controlar en los constructores de secciones.
   */
  requestFullProfile(): void {
    void this.ensureFullProfileLoaded().catch(() => {
      // Failure is recorded in reactive error state for section-level recovery UI
    });
  }

  /**
   * Reintenta la carga del chunk del perfil para el idioma activo tras un fallo.
   */
  async retryLoad(): Promise<LinkedInProfile | null> {
    const targetLocale = this.localeService.locale();
    this.clearLocaleError(targetLocale);
    try {
      return await this.ensureFullProfileLoaded();
    } catch {
      return null;
    }
  }

  /**
   * Asegura que el chunk completo del perfil para el idioma activo esté cargado.
   * Llamado por hidratación de secciones diferidas, prefetch de secciones o loadProfile().
   */
  async ensureFullProfileLoaded(): Promise<LinkedInProfile> {
    this.fullProfileRequested = true;
    const targetLocale = this.localeService.locale();

    if (targetLocale === this.loadedLocale()) {
      const current = this.profile();
      if (current !== null) {
        this.clearLocaleError(targetLocale);
        this.isLoading.set(false);
        return current;
      }
    }

    if (this.localeLoader === loadLocaleProfileData) {
      const cached = cachedProfiles[targetLocale];
      if (cached) {
        this.instanceProfileCache[targetLocale] = cached;
        this.clearLocaleError(targetLocale);
        if (this.localeService.locale() === targetLocale) {
          this.loadedLocale.set(targetLocale);
          this.isLoading.set(false);
          this.profile.set(cached);
        }
        return cached;
      }
    }

    this.clearLocaleError(targetLocale);
    this.isLoading.set(true);
    try {
      const loadedProfile = await this.localeLoader(targetLocale);
      this.instanceProfileCache[targetLocale] = loadedProfile;
      this.clearLocaleError(targetLocale);
      if (this.localeService.locale() === targetLocale) {
        this.loadedLocale.set(targetLocale);
        this.profile.set(loadedProfile);
      }
      return loadedProfile;
    } catch (error) {
      this.setLocaleError(targetLocale, normalizeLoadError(error, targetLocale));
      throw error;
    } finally {
      if (this.localeService.locale() === targetLocale) {
        this.isLoading.set(false);
      }
    }
  }

  /**
   * Devuelve el resumen ligero (shell) para un idioma específico sin mutar el idioma global.
   */
  getShellForLocale(locale: Locale): ProfileShell {
    return profileShellBundle[locale] ?? profileShellBundle.en;
  }

  /**
   * Devuelve el perfil completo en caché para un idioma específico si ya está disponible.
   */
  getCachedProfileForLocale(locale: Locale): LinkedInProfile | null {
    if (this.loadedLocale() === locale && this.profile() !== null) {
      return this.profile();
    }
    const instanceCached = this.instanceProfileCache[locale];
    if (instanceCached) {
      return instanceCached;
    }
    if (this.localeLoader === loadLocaleProfileData) {
      return cachedProfiles[locale] ?? null;
    }
    return null;
  }

  /**
   * Carga el perfil completo para un idioma específico reutilizando la caché de chunks
   * sin mutar el estado global de LocaleService ni del perfil activo.
   */
  async loadProfileForLocale(locale: Locale): Promise<LinkedInProfile> {
    const cached = this.getCachedProfileForLocale(locale);
    if (cached) {
      return cached;
    }

    let pending = this.inFlightLocaleProfiles[locale];
    if (!pending) {
      pending = this.localeLoader(locale)
        .then((loadedProfile) => {
          this.instanceProfileCache[locale] = loadedProfile;
          return loadedProfile;
        })
        .finally(() => {
          delete this.inFlightLocaleProfiles[locale];
        });
      this.inFlightLocaleProfiles[locale] = pending;
    }

    return pending;
  }

  /**
   * Carga los datos del perfil del idioma activo (compatibilidad de API)
   */
  async loadProfile(): Promise<LinkedInProfile> {
    const targetLocale = this.localeService.locale();
    const current = this.profile();
    const currentLoadedLocale = this.loadedLocale();
    if (current && (currentLoadedLocale === targetLocale || currentLoadedLocale === null)) {
      return current;
    }
    return this.ensureFullProfileLoaded();
  }

  private setLocaleError(locale: Locale, error: Error): void {
    this.localeErrors.update((current) => ({
      ...current,
      [locale]: error,
    }));
  }

  private clearLocaleError(locale: Locale): void {
    if (!this.localeErrors()[locale]) {
      return;
    }
    this.localeErrors.update((current) => {
      const next = { ...current };
      delete next[locale];
      return next;
    });
  }

  /**
   * Formatea la fecha de sincronización según el idioma activo
   */
  getLastSyncedAt(): string | null {
    const data = this.profile();
    if (!data?._meta?.syncedAt) return null;
    return new Date(data._meta.syncedAt).toLocaleDateString(this.localeService.intlLocale(), {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }
}
