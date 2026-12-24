/**
 * Servicio para consumir los datos del perfil sincronizados desde LinkedIn.
 * Los datos se cargan desde un JSON estático generado durante el build.
 */

import { computed, Injectable, signal } from '@angular/core';
import profileData from '../../../assets/data/profile.json';
import projectsEditorialData from '../../../assets/data/projects-editorial.json';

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

export interface ProjectNarrative {
  challenge: string;
  architecture: string;
  impact: string;
}

export interface ProjectPreview {
  src: string;
  alt: string;
  width: number;
  height: number;
}

export interface ProjectEditorialEntry {
  id?: string;
  matchName?: string;
  featured?: boolean;
  badge?: string | null;
  category?: string | null;
  narrative?: ProjectNarrative | null;
  preview?: ProjectPreview | null;
  ctaLabel?: string | null;
  associatedWith?: string | null;
  technologies?: string[];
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
  featured?: boolean;
  badge?: string | null;
  category?: string | null;
  narrative?: ProjectNarrative | null;
  preview?: ProjectPreview | null;
  ctaLabel?: string | null;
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

export function normalizeProjectKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function mergeProjectsWithEditorial(
  projects: ProfileProject[],
  editorialEntries: ProjectEditorialEntry[]
): ProfileProject[] {
  const byId = new Map<string, ProjectEditorialEntry>();
  const byName = new Map<string, ProjectEditorialEntry>();

  for (const entry of editorialEntries) {
    if (entry.id) {
      byId.set(entry.id, entry);
    }
    if (entry.matchName) {
      byName.set(normalizeProjectKey(entry.matchName), entry);
    }
  }

  return projects.map((project) => {
    const editorial = byId.get(project.id) ?? byName.get(normalizeProjectKey(project.name));
    const baseTechnologies = Array.isArray(project.technologies) ? project.technologies : [];
    const mergedTechnologies =
      baseTechnologies.length > 0 ? baseTechnologies : (editorial?.technologies ?? []);

    return {
      ...project,
      images: Array.isArray(project.images) ? project.images : [],
      associatedWith: project.associatedWith ?? editorial?.associatedWith ?? null,
      technologies: mergedTechnologies,
      ...(editorial
        ? {
            featured: editorial.featured,
            badge: editorial.badge ?? null,
            category: editorial.category ?? null,
            narrative: editorial.narrative ?? null,
            preview: editorial.preview ?? null,
            ctaLabel: editorial.ctaLabel ?? null,
          }
        : {}),
    };
  });
}

function buildInitialProfile(): LinkedInProfile {
  const baseProfile = profileData as LinkedInProfile;
  const editorialProjects =
    (projectsEditorialData as { projects?: ProjectEditorialEntry[] }).projects ?? [];

  return {
    ...baseProfile,
    projects: mergeProjectsWithEditorial(baseProfile.projects ?? [], editorialProjects),
  };
}

const initialProfile = buildInitialProfile();

@Injectable({
  providedIn: 'root',
})
export class ProfileService {
  readonly profile = signal<LinkedInProfile | null>(initialProfile);
  readonly isLoading = computed(() => false);
  readonly error = computed(() => undefined);

  /**
   * Carga los datos del perfil desde el JSON estático (compatibilidad de API)
   */
  async loadProfile(): Promise<LinkedInProfile> {
    return this.profile() ?? initialProfile;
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
