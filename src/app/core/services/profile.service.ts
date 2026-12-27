/**
 * Servicio para consumir los datos del perfil sincronizados desde LinkedIn.
 * Los datos base en inglés se pre-combinan y validan en build time (profile.generated.json).
 * La edición en español (profile.editorial.es.json) se carga mediante importación
 * dinámica solo cuando el idioma activo es 'es' (sin Zod en runtime).
 */

import { computed, effect, Injectable, inject, signal } from '@angular/core';
import generatedProfileData from '../../../assets/data/profile.generated.json';
import type { LinkedInProfile } from '../schemas/profile.schema';
import { mergeProfileData, type ProfileEditorialOverrides } from '../utils/profile-merge.mjs';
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
  ProfileSkill,
} from '../schemas/profile.schema';

const englishProfileData = generatedProfileData as unknown as LinkedInProfile;

let cachedSpanishProfileData: LinkedInProfile | null = null;
let spanishProfilePromise: Promise<LinkedInProfile> | null = null;

async function loadSpanishProfileData(): Promise<LinkedInProfile> {
  if (cachedSpanishProfileData) {
    return cachedSpanishProfileData;
  }
  if (!spanishProfilePromise) {
    spanishProfilePromise = import('../../../assets/data/profile.editorial.es.json')
      .then((module) => {
        const editorialEs = (module.default ?? module) as ProfileEditorialOverrides;
        cachedSpanishProfileData = mergeProfileData(englishProfileData, editorialEs);
        return cachedSpanishProfileData;
      })
      .catch((error) => {
        spanishProfilePromise = null;
        throw error;
      });
  }
  return spanishProfilePromise;
}

@Injectable({
  providedIn: 'root',
})
export class ProfileService {
  private readonly localeService = inject(LocaleService);
  private loadedLocale: 'en' | 'es' = 'en';

  readonly profile = signal<LinkedInProfile | null>(englishProfileData);
  readonly isLoading = signal<boolean>(false);
  readonly error = computed(() => undefined);

  constructor() {
    effect(() => {
      const targetLocale = this.localeService.locale();
      if (targetLocale === this.loadedLocale) {
        return;
      }

      if (targetLocale === 'en') {
        this.loadedLocale = 'en';
        this.isLoading.set(false);
        this.profile.set(englishProfileData);
        return;
      }

      if (cachedSpanishProfileData) {
        this.loadedLocale = 'es';
        this.isLoading.set(false);
        this.profile.set(cachedSpanishProfileData);
        return;
      }

      this.isLoading.set(true);
      void loadSpanishProfileData()
        .then((spanishProfile) => {
          if (this.localeService.locale() !== 'es') {
            return;
          }
          this.loadedLocale = 'es';
          this.profile.set(spanishProfile);
        })
        .catch(() => {
          // Keep current profile as graceful fallback if dynamic chunk fails
        })
        .finally(() => {
          if (this.localeService.locale() === 'es') {
            this.isLoading.set(false);
          }
        });
    });
  }

  /**
   * Carga los datos del perfil del idioma activo (compatibilidad de API)
   */
  async loadProfile(): Promise<LinkedInProfile> {
    if (this.localeService.locale() === 'es') {
      const spanishProfile = await loadSpanishProfileData();
      if (this.localeService.locale() === 'es') {
        this.loadedLocale = 'es';
        this.profile.set(spanishProfile);
      }
      return spanishProfile;
    }
    return this.profile() ?? englishProfileData;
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
