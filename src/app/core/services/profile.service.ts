/**
 * Servicio para consumir los datos del perfil sincronizados desde LinkedIn.
 * Los datos se cargan desde un JSON estático generado durante el build.
 */

import { computed, Injectable, signal } from '@angular/core';
import profileData from '../../../assets/data/profile.json';
import editorialData from '../../../assets/data/profile-editorial.json';

export interface ProfileEditorial {
  headline?: string;
  valueProposition?: string;
  locationDisplay?: string;
  summary?: string;
  featuredSkills?: string[];
}

export interface ProfileMeta {
  source: string;
  syncedAt: string;
  profileId: string;
  note?: string;
}

export interface ProfileLocation {
  city: string | null;
  country: string | null;
  countryCode: string | null;
}

export interface ProfileExperience {
  id: string;
  title: string;
  company: string | null;
  companyLogoUrl: string | null;
  location: string | null;
  employmentType: string | null;
  startDate: string;
  endDate: string | null;
  isCurrent: boolean;
  description: string | null;
  skills: string[];
}

export interface ProfileEducation {
  id: string;
  school: string;
  degree: string | null;
  fieldOfStudy: string | null;
  startDate: string;
  endDate: string | null;
  grade: string | null;
  activities: string | null;
}

export interface ProfileSkill {
  name: string;
  expert: boolean;
}

export interface ProfileCertification {
  id: string;
  name: string;
  issuingOrganization: string;
  issueDate: string;
  expirationDate: string | null;
  credentialUrl: string | null;
}

export interface ProfileProject {
  id: string;
  name: string;
  description: string | null;
  url: string | null;
  technologies: string[];
  startDate: string;
  endDate: string | null;
}

export interface ProfileLanguage {
  language: string;
  proficiency: string;
}

export interface ProfileContactInfo {
  email: string | null;
  website: string | null;
  github: string | null;
  twitter: string | null;
}

export interface ProfileHonor {
  title: string;
  description: string;
}

export interface LinkedInProfile {
  _meta: ProfileMeta;
  firstName: string;
  lastName: string;
  fullName: string;
  headline: string | null;
  valueProposition?: string | null;
  locationDisplay?: string | null;
  featuredSkills?: string[];
  email: string | null;
  linkedInUrl: string | null;
  vanityName: string | null;
  profilePictureUrl: string | null;
  location: ProfileLocation;
  summary: string | null;
  industry: string | null;
  experience: ProfileExperience[];
  education: ProfileEducation[];
  skills: ProfileSkill[];
  certifications: ProfileCertification[];
  projects: ProfileProject[];
  languages: ProfileLanguage[];
  contactInfo: ProfileContactInfo;
  interests: string[];
  honors: ProfileHonor[];
}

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
  profileData as LinkedInProfile,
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
