/**
 * Servicio para consumir los datos del perfil sincronizados desde LinkedIn.
 * Los datos se pre-combinan y validan en build time (profile.generated.json).
 */

import { computed, Injectable, signal } from '@angular/core';
import generatedProfileData from '../../../assets/data/profile.generated.json';
import type { LinkedInProfile } from '../schemas/profile.schema';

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

const mergedProfileData = generatedProfileData as unknown as LinkedInProfile;

@Injectable({
  providedIn: 'root',
})
export class ProfileService {
  readonly profile = signal<LinkedInProfile | null>(mergedProfileData);
  readonly isLoading = computed(() => false);
  readonly error = computed(() => undefined);

  /**
   * Carga los datos del perfil desde el JSON estático (compatibilidad de API)
   */
  async loadProfile(): Promise<LinkedInProfile> {
    return this.profile() ?? mergedProfileData;
  }

  /**
   * Formatea la fecha de sincronización
   */
  getLastSyncedAt(): string | null {
    const data = this.profile();
    if (!data?._meta?.syncedAt) return null;
    return new Date(data._meta.syncedAt).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }
}
