/**
 * Servicio para consumir los datos del perfil sincronizados desde LinkedIn.
 * Los datos se cargan desde un JSON estático generado durante el build.
 */

import { computed, Injectable, signal } from '@angular/core';
import editorialProfileData from '../../../assets/data/profile.editorial.json';
import syncedProfileData from '../../../assets/data/profile.synced.json';
import { mergeProfileData, type ProfileEditorialOverrides } from '../utils/profile-merge.mjs';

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
  images?: string[];
  associatedWith?: string | null;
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

const mergedProfileData: LinkedInProfile = mergeProfileData(
  syncedProfileData as LinkedInProfile,
  editorialProfileData as ProfileEditorialOverrides
);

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
    return new Date(data._meta.syncedAt).toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }
}
