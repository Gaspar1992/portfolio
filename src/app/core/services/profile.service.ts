/**
 * Servicio para consumir los datos del perfil sincronizados desde LinkedIn.
 * Los datos se cargan desde un JSON estático generado durante el build.
 */

import { computed, Injectable, signal } from '@angular/core';
import profileData from '../../../assets/data/profile.json';
import projectsEditorialData from '../../../assets/data/projects-editorial.json';
import {
  type LinkedInProfile,
  type ProfileProject,
  type ProjectNarrative,
  type ProjectPreview,
  parseLinkedInProfile,
} from '../schemas/profile.schema';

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
  ProjectNarrative,
  ProjectPreview,
} from '../schemas/profile.schema';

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

const VALIDATED_PROFILE: LinkedInProfile = parseLinkedInProfile(profileData);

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
  const editorialProjects =
    (projectsEditorialData as { projects?: ProjectEditorialEntry[] }).projects ?? [];

  return {
    ...VALIDATED_PROFILE,
    projects: mergeProjectsWithEditorial(VALIDATED_PROFILE.projects ?? [], editorialProjects),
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
