/**
 * Servicio para consumir los datos del perfil sincronizados desde LinkedIn.
 * Solo el resumen ligero multi-idioma (profile.shell.generated.json) se importa
 * estáticamente para el render inicial síncrono (hero, prueba social, metadatos,
 * footer y brief de recruiter). Los perfiles completos en inglés
 * (profile.generated.json) y español (profile.generated.es.json) se cargan
 * dinámicamente por idioma bajo demanda (cero Zod y cero merge en runtime).
 */

import { computed, effect, Injectable, inject, signal } from '@angular/core';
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

@Injectable({
  providedIn: 'root',
})
export class ProfileService {
  private readonly localeService = inject(LocaleService);
  private loadedLocale: Locale | null = null;
  private fullProfileRequested = false;

  readonly shell = computed<ProfileShell>(
    () => profileShellBundle[this.localeService.locale()] ?? profileShellBundle.en
  );
  readonly profile = signal<LinkedInProfile | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly error = computed(() => undefined);

  constructor() {
    effect(() => {
      const targetLocale = this.localeService.locale();
      if (!this.fullProfileRequested) {
        return;
      }
      if (targetLocale === this.loadedLocale && this.profile() !== null) {
        return;
      }

      void this.ensureFullProfileLoaded().catch(() => {
        // Keep current profile as graceful fallback if dynamic chunk fails
      });
    });
  }

  /**
   * Asegura que el chunk completo del perfil para el idioma activo esté cargado.
   * Llamado por entrada en viewport de secciones diferidas, prefetch en idle o loadProfile().
   */
  async ensureFullProfileLoaded(): Promise<LinkedInProfile> {
    this.fullProfileRequested = true;
    const targetLocale = this.localeService.locale();

    if (targetLocale === this.loadedLocale) {
      const current = this.profile();
      if (current !== null) {
        this.isLoading.set(false);
        return current;
      }
    }

    const cached = cachedProfiles[targetLocale];
    if (cached) {
      if (this.localeService.locale() === targetLocale) {
        this.loadedLocale = targetLocale;
        this.isLoading.set(false);
        this.profile.set(cached);
      }
      return cached;
    }

    this.isLoading.set(true);
    try {
      const loadedProfile = await loadLocaleProfileData(targetLocale);
      if (this.localeService.locale() === targetLocale) {
        this.loadedLocale = targetLocale;
        this.profile.set(loadedProfile);
      }
      return loadedProfile;
    } finally {
      if (this.localeService.locale() === targetLocale) {
        this.isLoading.set(false);
      }
    }
  }

  /**
   * Carga los datos del perfil del idioma activo (compatibilidad de API)
   */
  async loadProfile(): Promise<LinkedInProfile> {
    const targetLocale = this.localeService.locale();
    const current = this.profile();
    if (current && (this.loadedLocale === targetLocale || this.loadedLocale === null)) {
      return current;
    }
    return this.ensureFullProfileLoaded();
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
