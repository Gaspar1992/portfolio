/**
 * Servicio para consumir los datos del perfil sincronizados desde LinkedIn.
 * La edición en inglés se carga de forma síncrona para el primer renderizado;
 * la edición en español (profile.editorial.es.json) se carga mediante importación
 * dinámica solo cuando el idioma activo es 'es'.
 */

import { computed, effect, Injectable, inject, signal } from '@angular/core';
import editorialProfileData from '../../../assets/data/profile.editorial.json';
import syncedProfileData from '../../../assets/data/profile.synced.json';
import { type LinkedInProfile, parseLinkedInProfile } from '../schemas/profile.schema';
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

const englishProfileData: LinkedInProfile = parseLinkedInProfile(
  mergeProfileData(
    syncedProfileData as unknown as LinkedInProfile,
    editorialProfileData as ProfileEditorialOverrides
  )
);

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
        cachedSpanishProfileData = parseLinkedInProfile(
          mergeProfileData(syncedProfileData as unknown as LinkedInProfile, editorialEs)
        );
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
