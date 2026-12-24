/**
 * Servicio para consumir los datos del perfil sincronizados desde LinkedIn.
 * Los datos se cargan desde un JSON estático generado durante el build.
 */

import { computed, Injectable, signal } from '@angular/core';
import profileData from '../../../assets/data/profile.json';
import editorialData from '../../../assets/data/profile-editorial.json';
import { type LinkedInProfile, parseLinkedInProfile } from '../schemas/profile.schema';

export interface ProfileEditorial {
  headline?: string;
  valueProposition?: string;
  locationDisplay?: string;
  summary?: string;
  featuredSkills?: string[];
}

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

const VALIDATED_PROFILE: LinkedInProfile = parseLinkedInProfile(profileData);

export function mergeProfileWithEditorial(
  raw: LinkedInProfile,
  editorial?: ProfileEditorial | null
): LinkedInProfile {
  if (!editorial) {
    return raw;
  }

  const headline = editorial.headline?.trim();
  const valueProposition = editorial.valueProposition?.trim();
  const locationDisplay = editorial.locationDisplay?.trim();
  const summary = editorial.summary?.trim();
  const featuredSkills = Array.isArray(editorial.featuredSkills)
    ? editorial.featuredSkills.map((skill) => skill.trim()).filter(Boolean)
    : undefined;

  return {
    ...raw,
    headline: headline || raw.headline,
    valueProposition: valueProposition || raw.valueProposition || null,
    locationDisplay: locationDisplay || raw.locationDisplay || null,
    summary: summary || raw.summary,
    featuredSkills:
      featuredSkills && featuredSkills.length > 0 ? featuredSkills : raw.featuredSkills,
  };
}

export function formatProfileLocation(profile: LinkedInProfile | null | undefined): string {
  if (!profile) return '';
  const editorialLocation = profile.locationDisplay?.trim();
  if (editorialLocation) return editorialLocation;
  return [profile.location?.city, profile.location?.country]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');
}

const DEFAULT_PROFILE: LinkedInProfile = mergeProfileWithEditorial(
  VALIDATED_PROFILE,
  editorialData as ProfileEditorial
);

@Injectable({
  providedIn: 'root',
})
export class ProfileService {
  readonly profile = signal<LinkedInProfile | null>(DEFAULT_PROFILE);
  readonly isLoading = computed(() => false);
  readonly error = computed(() => undefined);

  /**
   * Carga los datos del perfil desde el JSON estático (compatibilidad de API)
   */
  async loadProfile(): Promise<LinkedInProfile> {
    return this.profile() ?? DEFAULT_PROFILE;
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
