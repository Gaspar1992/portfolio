import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface GeneratedExperience {
  readonly id: string;
  readonly company: string;
  readonly title: string;
  readonly startDate?: string | null;
  readonly isCurrent?: boolean;
  readonly scope?: string | null;
  readonly impact?: string | null;
}

export interface GeneratedProjectDecision {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly evidenceUrl?: string;
}

export interface GeneratedProject {
  readonly id: string;
  readonly name: string;
  readonly slug?: string | null;
  readonly startDate?: string | null;
  readonly endDate?: string | null;
  readonly featured?: boolean;
  readonly decisions?: readonly GeneratedProjectDecision[];
}

export interface GeneratedProfileData {
  readonly experience: readonly GeneratedExperience[];
  readonly projects: readonly GeneratedProject[];
}

const GENERATED_PROFILE_PATH = join(
  __dirname,
  '..',
  '..',
  'src',
  'assets',
  'data',
  'profile.generated.json'
);
const GENERATED_BLUEPRINTS_PATH = join(
  __dirname,
  '..',
  '..',
  'src',
  'assets',
  'data',
  'profile.blueprints.generated.json'
);

let cachedProfile: GeneratedProfileData | null = null;

export function loadGeneratedProfile(): GeneratedProfileData {
  if (!cachedProfile) {
    const profile = JSON.parse(
      readFileSync(GENERATED_PROFILE_PATH, 'utf8')
    ) as GeneratedProfileData;
    const blueprints = JSON.parse(readFileSync(GENERATED_BLUEPRINTS_PATH, 'utf8')) as Record<
      string,
      Partial<GeneratedProject>
    >;
    cachedProfile = {
      ...profile,
      projects: profile.projects.map((project) => {
        const blueprint = blueprints[project.id];
        return blueprint ? { ...project, ...blueprint } : project;
      }),
    };
  }
  return cachedProfile;
}

export function getSortedGeneratedProjects(
  profile: GeneratedProfileData = loadGeneratedProfile()
): GeneratedProject[] {
  return [...profile.projects].sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''));
}

export function getFeaturedGeneratedProjects(
  profile: GeneratedProfileData = loadGeneratedProfile()
): GeneratedProject[] {
  return getSortedGeneratedProjects(profile).filter((project) => project.featured !== false);
}

export function getArchivedGeneratedProjects(
  profile: GeneratedProfileData = loadGeneratedProfile()
): GeneratedProject[] {
  return getSortedGeneratedProjects(profile).filter((project) => project.featured === false);
}
