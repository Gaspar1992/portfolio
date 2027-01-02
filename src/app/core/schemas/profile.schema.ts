import type { infer as ZodInfer } from 'zod/mini';
import {
  array,
  boolean,
  int,
  iso,
  literal,
  minLength,
  nonnegative,
  nullable,
  number,
  optional,
  record,
  refine,
  regex,
  strictObject,
  string,
  union,
} from 'zod/mini';
import { isSafeHttpUrl, isSafeImageUrlOrAssetPath } from '../utils/url-validation.mjs';

const nonEmptyString = string().check(minLength(1));
const isoDateSchema = iso.date();
const isoYearMonthSchema = string().check(regex(/^\d{4}-\d{2}$/));
const isoDateTimeSchema = iso.datetime();
const safeHttpUrlSchema = string().check(refine(isSafeHttpUrl, 'Must be a valid http(s) URL'));
const safeAssetOrHttpUrlSchema = string().check(
  refine(isSafeImageUrlOrAssetPath, 'Must be a valid http(s) URL or safe relative asset path')
);

export const profileMetaSchema = strictObject({
  source: nonEmptyString,
  syncedAt: isoDateTimeSchema,
  lastVerifiedAt: optional(isoDateTimeSchema),
  profileId: nonEmptyString,
  note: optional(string()),
});

export const profileLocationSchema = strictObject({
  city: nullable(string()),
  country: nullable(string()),
  countryCode: nullable(string()),
});

export const profileExperienceSchema = strictObject({
  id: nonEmptyString,
  title: string(),
  company: nullable(string()),
  companyLogoUrl: nullable(safeHttpUrlSchema),
  location: nullable(string()),
  employmentType: nullable(string()),
  startDate: nullable(isoDateSchema),
  endDate: nullable(isoDateSchema),
  isCurrent: boolean(),
  description: nullable(string()),
  skills: array(string()),
  summary: optional(nullable(string())),
  highlights: optional(array(nonEmptyString)),
  scope: optional(nullable(string())),
  impact: optional(nullable(string())),
  relatedProjectIds: optional(array(nonEmptyString)),
});

export const profileEducationSchema = strictObject({
  id: nonEmptyString,
  school: string(),
  degree: nullable(string()),
  fieldOfStudy: nullable(string()),
  startDate: nullable(isoDateSchema),
  endDate: nullable(isoDateSchema),
  grade: nullable(string()),
  activities: nullable(string()),
  relatedProjectIds: optional(array(nonEmptyString)),
});

export const profileSkillSchema = strictObject({
  name: nonEmptyString,
  expert: boolean(),
});

export const profileCertificationSchema = strictObject({
  id: nonEmptyString,
  name: string(),
  issuingOrganization: string(),
  issueDate: nullable(isoDateSchema),
  expirationDate: nullable(isoDateSchema),
  credentialUrl: nullable(safeHttpUrlSchema),
  featured: optional(boolean()),
  order: optional(number().check(int(), nonnegative())),
  relatedSkills: optional(array(string())),
});

export const profileProjectNarrativeSchema = strictObject({
  challenge: string(),
  architecture: string(),
  impact: string(),
});

export const profileProjectPreviewSchema = strictObject({
  src: safeAssetOrHttpUrlSchema,
  srcNoir: optional(safeAssetOrHttpUrlSchema),
  alt: nonEmptyString,
  width: number().check(int(), nonnegative()),
  height: number().check(int(), nonnegative()),
});

export const profileProjectBlueprintNodeSchema = strictObject({
  title: nonEmptyString,
  subtitle: optional(string()),
  role: optional(string()),
  detail: optional(string()),
});

export const profileProjectLayerSchema = strictObject({
  id: nonEmptyString,
  order: number().check(int(), nonnegative()),
  code: nonEmptyString,
  title: nonEmptyString,
  subtitle: nonEmptyString,
  nodes: optional(array(profileProjectBlueprintNodeSchema)),
  decisionId: nonEmptyString,
});

export const profileProjectDecisionSchema = strictObject({
  id: nonEmptyString,
  layerId: nonEmptyString,
  code: nonEmptyString,
  title: nonEmptyString,
  context: nonEmptyString,
  decision: nonEmptyString,
  tradeoff: nonEmptyString,
  alternatives: array(nonEmptyString),
  evidence: nonEmptyString,
  evidenceUrl: optional(nullable(safeHttpUrlSchema)),
});

export const profileProjectArtifactSchema = strictObject({
  label: nonEmptyString,
  summary: nonEmptyString,
  url: optional(nullable(safeHttpUrlSchema)),
  specNote: optional(nullable(nonEmptyString)),
  proofBadge: optional(nullable(nonEmptyString)),
});

const blueprintVariantValues = new Set(['worker-sandbox', 'nx-monorepo', 'agentic-mcp']);
const blueprintVariantSchema = string().check(
  refine(
    (value) => blueprintVariantValues.has(value),
    'Must be one of: worker-sandbox, nx-monorepo, agentic-mcp'
  )
);

const profileProjectFields = {
  id: nonEmptyString,
  slug: optional(nullable(nonEmptyString)),
  name: string(),
  description: nullable(string()),
  url: nullable(safeHttpUrlSchema),
  technologies: array(string()),
  relatedSkills: optional(array(string())),
  startDate: nullable(isoDateSchema),
  endDate: nullable(isoDateSchema),
  associatedWith: optional(nullable(string())),
  images: optional(array(safeHttpUrlSchema)),
  featured: optional(boolean()),
  badge: optional(nullable(string())),
  category: optional(nullable(string())),
  ctaLabel: optional(nullable(string())),
  narrative: optional(nullable(profileProjectNarrativeSchema)),
  preview: optional(nullable(profileProjectPreviewSchema)),
  blueprintVariant: optional(nullable(blueprintVariantSchema)),
  blueprintSubtitle: optional(nullable(nonEmptyString)),
  defaultLayerId: optional(nullable(nonEmptyString)),
  layers: optional(array(profileProjectLayerSchema)),
  decisions: optional(array(profileProjectDecisionSchema)),
  artifacts: optional(array(profileProjectArtifactSchema)),
};

export const profileProjectSchema = strictObject(profileProjectFields);

export const mergedProfileProjectSchema = strictObject({
  ...profileProjectFields,
  featured: boolean(),
});

export const profileProjectBlueprintSchema = strictObject({
  narrative: optional(nullable(profileProjectNarrativeSchema)),
  layers: optional(array(profileProjectLayerSchema)),
  decisions: optional(array(profileProjectDecisionSchema)),
  artifacts: optional(array(profileProjectArtifactSchema)),
});

export const profileProjectBlueprintsMapSchema = record(
  nonEmptyString,
  profileProjectBlueprintSchema
);

export const profileLanguageSchema = strictObject({
  language: string(),
  proficiency: string(),
});

export const profileContactInfoSchema = strictObject({
  email: nullable(string()),
  website: nullable(safeHttpUrlSchema),
  github: nullable(safeHttpUrlSchema),
  twitter: nullable(safeHttpUrlSchema),
});

export const profileHonorSchema = strictObject({
  title: string(),
  description: string(),
});

const aboutManifestoTargetSectionSchema = union([
  literal('projects'),
  literal('experience'),
  literal('contact'),
]);

export const profileAboutManifestoPillarSchema = strictObject({
  title: nonEmptyString,
  summary: nonEmptyString,
  targetSection: aboutManifestoTargetSectionSchema,
  targetSubPath: optional(nonEmptyString),
  ctaLabel: optional(nonEmptyString),
});

export const profileAboutManifestoCollaborationSchema = strictObject({
  heading: nonEmptyString,
  modes: array(nonEmptyString).check(minLength(1)),
  ctaLabel: nonEmptyString,
  targetSection: aboutManifestoTargetSectionSchema,
});

export const profileAboutManifestoSchema = strictObject({
  pillars: array(profileAboutManifestoPillarSchema).check(minLength(1)),
  collaboration: profileAboutManifestoCollaborationSchema,
});

const linkedInProfileFields = {
  _meta: profileMetaSchema,
  firstName: string(),
  lastName: string(),
  fullName: string(),
  headline: nullable(string()),
  valueProposition: optional(nullable(string())),
  locationDisplay: optional(nullable(string())),
  featuredSkills: optional(array(string())),
  email: nullable(string()),
  linkedInUrl: nullable(safeHttpUrlSchema),
  vanityName: nullable(string()),
  profilePictureUrl: nullable(safeAssetOrHttpUrlSchema),
  location: profileLocationSchema,
  summary: nullable(string()),
  aboutManifesto: optional(nullable(profileAboutManifestoSchema)),
  industry: nullable(string()),
  experience: array(profileExperienceSchema),
  education: array(profileEducationSchema),
  skills: array(profileSkillSchema),
  certifications: array(profileCertificationSchema),
  projects: array(profileProjectSchema),
  languages: array(profileLanguageSchema),
  contactInfo: profileContactInfoSchema,
  interests: array(string()),
  honors: array(profileHonorSchema),
};

export const linkedInProfileSchema = strictObject(linkedInProfileFields);

export const mergedLinkedInProfileSchema = strictObject({
  ...linkedInProfileFields,
  projects: array(mergedProfileProjectSchema),
});

export const profileShellSchema = strictObject({
  firstName: string(),
  lastName: string(),
  fullName: string(),
  headline: nullable(string()),
  valueProposition: nullable(string()),
  locationDisplay: nullable(string()),
  location: profileLocationSchema,
  linkedInUrl: nullable(safeHttpUrlSchema),
  featuredSkills: array(string()),
  contactInfo: profileContactInfoSchema,
  careerStartYear: nullable(number().check(int(), nonnegative())),
  architectSince: nullable(number().check(int(), nonnegative())),
  featuredProjects: array(string()),
  featuredProjectsCount: number().check(int(), nonnegative()),
});

export const profileShellBundleSchema = strictObject({
  en: profileShellSchema,
  es: profileShellSchema,
});

export const profileEditorialContactInfoSchema = strictObject({
  email: optional(nullable(string())),
  website: optional(nullable(safeHttpUrlSchema)),
  github: optional(nullable(safeHttpUrlSchema)),
  twitter: optional(nullable(safeHttpUrlSchema)),
});

export const experienceMatchKeySchema = strictObject({
  company: optional(nullable(string())),
  title: optional(nullable(string())),
  startDate: optional(nullable(union([isoDateSchema, isoYearMonthSchema]))),
});

export const experienceEnrichmentSchema = strictObject({
  match: experienceMatchKeySchema,
  title: optional(nullable(string())),
  location: optional(nullable(string())),
  employmentType: optional(nullable(string())),
  skills: optional(array(string())),
  summary: optional(nullable(string())),
  highlights: optional(array(nonEmptyString)),
  scope: optional(nullable(string())),
  impact: optional(nullable(string())),
  relatedProjectIds: optional(array(nonEmptyString)),
});

export const educationMatchKeySchema = strictObject({
  id: optional(nullable(nonEmptyString)),
  school: optional(nullable(nonEmptyString)),
  startDate: optional(nullable(union([isoDateSchema, isoYearMonthSchema]))),
});

export const educationEnrichmentSchema = strictObject({
  match: educationMatchKeySchema,
  degree: optional(nullable(string())),
  fieldOfStudy: optional(nullable(string())),
  activities: optional(nullable(string())),
  grade: optional(nullable(string())),
  relatedProjectIds: optional(array(nonEmptyString)),
});

export const certificationMatchKeySchema = strictObject({
  id: optional(nullable(nonEmptyString)),
  name: optional(nullable(nonEmptyString)),
});

export const certificationEnrichmentSchema = strictObject({
  match: certificationMatchKeySchema,
  name: optional(nullable(string())),
  featured: optional(boolean()),
  order: optional(number().check(int(), nonnegative())),
  relatedSkills: optional(array(string())),
});

export const languageMatchKeySchema = strictObject({
  language: nonEmptyString,
});

export const languageEnrichmentSchema = strictObject({
  match: languageMatchKeySchema,
  language: optional(nullable(string())),
  proficiency: optional(nullable(string())),
});

export const projectMatchKeySchema = strictObject({
  name: nonEmptyString,
});

export const projectEnrichmentSchema = strictObject({
  match: projectMatchKeySchema,
  slug: optional(nullable(nonEmptyString)),
  technologies: optional(array(string())),
  relatedSkills: optional(array(string())),
  images: optional(array(safeHttpUrlSchema)),
  associatedWith: optional(nullable(string())),
  url: optional(nullable(safeHttpUrlSchema)),
  description: optional(nullable(string())),
  featured: optional(boolean()),
  badge: optional(nullable(string())),
  category: optional(nullable(string())),
  ctaLabel: optional(nullable(string())),
  narrative: optional(nullable(profileProjectNarrativeSchema)),
  preview: optional(nullable(profileProjectPreviewSchema)),
  blueprintVariant: optional(nullable(blueprintVariantSchema)),
  blueprintSubtitle: optional(nullable(nonEmptyString)),
  defaultLayerId: optional(nullable(nonEmptyString)),
  layers: optional(array(profileProjectLayerSchema)),
  decisions: optional(array(profileProjectDecisionSchema)),
  artifacts: optional(array(profileProjectArtifactSchema)),
});

export const profileEditorialSchema = strictObject({
  email: optional(nullable(string())),
  profilePictureUrl: optional(nullable(safeAssetOrHttpUrlSchema)),
  headline: optional(nullable(string())),
  valueProposition: optional(nullable(string())),
  locationDisplay: optional(nullable(string())),
  location: optional(profileLocationSchema),
  featuredSkills: optional(array(string())),
  summary: optional(nullable(string())),
  aboutManifesto: optional(nullable(profileAboutManifestoSchema)),
  contactInfo: optional(profileEditorialContactInfoSchema),
  languages: optional(array(profileLanguageSchema)),
  languageEnrichments: optional(array(languageEnrichmentSchema)),
  skills: optional(union([record(nonEmptyString, boolean()), array(profileSkillSchema)])),
  experienceEnrichments: optional(array(experienceEnrichmentSchema)),
  educationEnrichments: optional(array(educationEnrichmentSchema)),
  certificationEnrichments: optional(array(certificationEnrichmentSchema)),
  projectEnrichments: optional(array(projectEnrichmentSchema)),
  projects: optional(array(profileProjectSchema)),
  interests: optional(array(string())),
  honors: optional(array(profileHonorSchema)),
});

export type ProfileMeta = ZodInfer<typeof profileMetaSchema>;
export type ProfileLocation = ZodInfer<typeof profileLocationSchema>;
export type ProfileExperience = ZodInfer<typeof profileExperienceSchema>;
export type ProfileEducation = ZodInfer<typeof profileEducationSchema>;
export type ProfileSkill = ZodInfer<typeof profileSkillSchema>;
export type ProfileCertification = ZodInfer<typeof profileCertificationSchema>;
export type ProfileProjectBlueprintNode = ZodInfer<typeof profileProjectBlueprintNodeSchema>;
export type ProfileProjectLayer = ZodInfer<typeof profileProjectLayerSchema>;
export type ProfileProjectDecision = ZodInfer<typeof profileProjectDecisionSchema>;
export type ProfileProjectArtifact = ZodInfer<typeof profileProjectArtifactSchema>;
export type ProfileProject = ZodInfer<typeof profileProjectSchema>;
export type MergedProfileProject = ZodInfer<typeof mergedProfileProjectSchema>;
export type ProfileProjectBlueprint = ZodInfer<typeof profileProjectBlueprintSchema>;
export type ProfileProjectBlueprintsMap = ZodInfer<typeof profileProjectBlueprintsMapSchema>;
export type ProfileLanguage = ZodInfer<typeof profileLanguageSchema>;
export type ProfileContactInfo = ZodInfer<typeof profileContactInfoSchema>;
export type ProfileHonor = ZodInfer<typeof profileHonorSchema>;
export type ProfileAboutManifestoTargetSection = 'projects' | 'experience' | 'contact';
export type ProfileAboutManifestoPillar = ZodInfer<typeof profileAboutManifestoPillarSchema>;
export type ProfileAboutManifestoCollaboration = ZodInfer<
  typeof profileAboutManifestoCollaborationSchema
>;
export type ProfileAboutManifesto = ZodInfer<typeof profileAboutManifestoSchema>;
export type LinkedInProfile = ZodInfer<typeof linkedInProfileSchema>;
export type MergedLinkedInProfile = ZodInfer<typeof mergedLinkedInProfileSchema>;
export type ProfileShell = ZodInfer<typeof profileShellSchema>;
export type ProfileShellBundle = ZodInfer<typeof profileShellBundleSchema>;
export type ProfileEditorial = ZodInfer<typeof profileEditorialSchema>;

interface ValidationIssue {
  code?: string;
  keys?: ReadonlyArray<string>;
  path: ReadonlyArray<PropertyKey>;
  message: string;
}

export function formatProfileValidationIssues(issues: ReadonlyArray<ValidationIssue>): string {
  return issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.map(String).join('.') : '<root>';
      const detail =
        issue.code === 'unrecognized_keys' && Array.isArray(issue.keys) && issue.keys.length > 0
          ? `Unrecognized key(s): ${issue.keys.join(', ')}`
          : issue.message;
      return `  - ${path}: ${detail}`;
    })
    .join('\n');
}

export function parseLinkedInProfile(data: unknown): LinkedInProfile {
  const result = linkedInProfileSchema.safeParse(data);
  if (!result.success) {
    throw new Error(
      `Invalid LinkedIn profile data:\n${formatProfileValidationIssues(result.error.issues)}`
    );
  }
  return result.data;
}

export function parseMergedLinkedInProfile(data: unknown): MergedLinkedInProfile {
  const result = mergedLinkedInProfileSchema.safeParse(data);
  if (!result.success) {
    throw new Error(
      `Invalid merged LinkedIn profile data:\n${formatProfileValidationIssues(result.error.issues)}`
    );
  }
  return result.data;
}

export function parseProfileEditorial(data: unknown): ProfileEditorial {
  const result = profileEditorialSchema.safeParse(data);
  if (!result.success) {
    throw new Error(
      `Invalid profile editorial data:\n${formatProfileValidationIssues(result.error.issues)}`
    );
  }
  return result.data;
}

export function parseProfileShellBundle(data: unknown): ProfileShellBundle {
  const result = profileShellBundleSchema.safeParse(data);
  if (!result.success) {
    throw new Error(
      `Invalid profile shell bundle data:\n${formatProfileValidationIssues(result.error.issues)}`
    );
  }
  return result.data;
}

export function parseProfileProjectBlueprints(data: unknown): ProfileProjectBlueprintsMap {
  const result = profileProjectBlueprintsMapSchema.safeParse(data);
  if (!result.success) {
    throw new Error(
      `Invalid profile project blueprints data:\n${formatProfileValidationIssues(result.error.issues)}`
    );
  }
  return result.data;
}
