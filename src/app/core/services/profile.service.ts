/**
 * Servicio para consumir los datos del perfil sincronizados desde LinkedIn.
 * Los datos se cargan desde un JSON estático generado durante el build.
 */

import { computed, Injectable, signal } from '@angular/core';
import editorialProfileData from '../../../assets/data/profile.editorial.json';
import syncedProfileData from '../../../assets/data/profile.synced.json';
import { type LinkedInProfile, parseLinkedInProfile } from '../schemas/profile.schema';
import { mergeProfileData, type ProfileEditorialOverrides } from '../utils/profile-merge.mjs';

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

const VALIDATED_PROFILE: LinkedInProfile = parseLinkedInProfile(
  mergeProfileData(
    syncedProfileData as LinkedInProfile,
    editorialProfileData as ProfileEditorialOverrides
  )
);

@Injectable({
  providedIn: 'root',
})
export class ProfileService {
  readonly profile = signal<LinkedInProfile | null>(VALIDATED_PROFILE);
  readonly isLoading = computed(() => false);
  readonly error = computed(() => undefined);

  /**
   * Carga los datos del perfil desde el JSON estático (compatibilidad de API)
   */
  async loadProfile(): Promise<LinkedInProfile> {
    return this.profile() ?? VALIDATED_PROFILE;
  }

  /**
   * Formatea la fecha de sincronización
   */
  getLastSyncedAt(): string | null {
    const data = this.profile();
    if (!data?._meta?.syncedAt) return null;
    return new Date(data._meta.syncedAt).toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }
}
