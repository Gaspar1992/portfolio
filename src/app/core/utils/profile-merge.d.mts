import type { LinkedInProfile, ProfileProject } from '../services/profile.service';

export interface ExperienceMatchKey {
  company?: string | null;
  title?: string | null;
  startDate?: string | null;
}

export interface ExperienceEnrichment {
  match: ExperienceMatchKey;
  title?: string | null;
  location?: string | null;
  employmentType?: string | null;
  skills?: string[];
  summary?: string | null;
  highlights?: string[];
  scope?: string | null;
  impact?: string | null;
  relatedProjectIds?: string[];
}

export interface EducationMatchKey {
  id?: string | null;
  school?: string | null;
  startDate?: string | null;
}

export interface EducationEnrichment {
  match: EducationMatchKey;
  degree?: string | null;
  fieldOfStudy?: string | null;
  activities?: string | null;
  grade?: string | null;
  relatedProjectIds?: string[];
}

export interface ProjectMatchKey {
  name: string;
}

export interface ProjectEnrichment {
  match: ProjectMatchKey;
  technologies?: string[];
  relatedSkills?: string[];
  images?: string[];
  associatedWith?: string | null;
  url?: string | null;
  description?: string | null;
  featured?: boolean;
  badge?: string | null;
  category?: string | null;
  ctaLabel?: string | null;
  narrative?: ProfileProject['narrative'];
  preview?: ProfileProject['preview'];
}

export interface CertificationMatchKey {
  id?: string | null;
  name?: string | null;
}

export interface CertificationEnrichment {
  match: CertificationMatchKey;
  name?: string | null;
  featured?: boolean;
  order?: number;
  relatedSkills?: string[];
}

export interface LanguageMatchKey {
  language: string;
}

export interface LanguageEnrichment {
  match: LanguageMatchKey;
  language?: string | null;
  proficiency?: string | null;
}

export interface ProfileEditorialOverrides {
  email?: string | null;
  profilePictureUrl?: string | null;
  headline?: string | null;
  valueProposition?: string | null;
  locationDisplay?: string | null;
  location?: Partial<LinkedInProfile['location']>;
  featuredSkills?: string[];
  summary?: string | null;
  aboutManifesto?: LinkedInProfile['aboutManifesto'];
  contactInfo?: {
    email?: string | null;
    website?: string | null;
    github?: string | null;
    twitter?: string | null;
  };
  languages?: LinkedInProfile['languages'];
  languageEnrichments?: LanguageEnrichment[];
  skills?: Record<string, boolean> | Array<{ name: string; expert: boolean }>;
  experienceEnrichments?: ExperienceEnrichment[];
  educationEnrichments?: EducationEnrichment[];
  certificationEnrichments?: CertificationEnrichment[];
  projectEnrichments?: ProjectEnrichment[];
  projects?: ProfileProject[];
  interests?: string[];
  honors?: LinkedInProfile['honors'];
}

export interface OrphanedEditorialKeys {
  experienceEnrichments: string[];
  educationEnrichments: string[];
  certificationEnrichments: string[];
  projectEnrichments: string[];
  languageEnrichments: string[];
  skills: string[];
  totalCount: number;
  hasOrphans: boolean;
}

export interface DuplicateProjectIdIssue {
  id: string;
  names: string[];
}

export interface UnresolvedRelatedProjectIdIssue {
  section: 'experience' | 'education';
  ownerId: string;
  ownerLabel: string;
  projectId: string;
}

export interface UnresolvedManifestoSubPathIssue {
  pillarIndex: number;
  pillarTitle: string;
  targetSubPath: string;
}

export interface UnresolvedCertificationSkillIssue {
  certId: string;
  certName: string;
  skill: string;
}

export interface ProjectIntegrityIssues {
  duplicateProjectIds: DuplicateProjectIdIssue[];
  unresolvedRelatedProjectIds: UnresolvedRelatedProjectIdIssue[];
  unresolvedManifestoSubPaths: UnresolvedManifestoSubPathIssue[];
  unresolvedCertificationSkills: UnresolvedCertificationSkillIssue[];
  totalCount: number;
  hasIssues: boolean;
}

export function normalizeKeyPart(value: string | null | undefined): string;
export function buildExperienceKey(exp: ExperienceMatchKey | null | undefined): string;
export function buildEducationKey(edu: EducationMatchKey | null | undefined): string;
export function buildProjectKey(project: { name?: string | null } | null | undefined): string;
export function buildCertificationKey(cert: { name?: string | null } | null | undefined): string;
export function buildLanguageKey(lang: { language?: string | null } | null | undefined): string;
export function findOrphanedEditorialKeys(
  synced: LinkedInProfile | null | undefined,
  editorial?: ProfileEditorialOverrides | null
): OrphanedEditorialKeys;
export function formatOrphanedEditorialKeys(
  orphans: Partial<OrphanedEditorialKeys> | null | undefined
): string;
export function findProjectIntegrityIssues(
  profile: LinkedInProfile | null | undefined
): ProjectIntegrityIssues;
export function formatProjectIntegrityIssues(
  issues: Partial<ProjectIntegrityIssues> | null | undefined
): string;
export function mergeProfileData(
  synced: LinkedInProfile,
  editorial?: ProfileEditorialOverrides
): LinkedInProfile;
