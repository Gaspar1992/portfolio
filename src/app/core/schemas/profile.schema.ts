import type { infer as ZodInfer } from 'zod/mini';
import {
  array,
  boolean,
  int,
  iso,
  minLength,
  nonnegative,
  nullable,
  number,
  optional,
  refine,
  strictObject,
  string,
} from 'zod/mini';
import { isSafeHttpUrl, isSafeImageUrlOrAssetPath } from '../utils/url-validation.mjs';

const nonEmptyString = string().check(minLength(1));
const isoDateSchema = iso.date();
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
  endorsementsCalculatedAt: optional(isoDateTimeSchema),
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
});

export const profileSkillSchema = strictObject({
  name: nonEmptyString,
  expert: boolean(),
  endorsements: optional(number().check(int(), nonnegative())),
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
});

const blueprintVariantValues = new Set(['worker-sandbox', 'nx-monorepo', 'agentic-mcp']);
const blueprintVariantSchema = string().check(
  refine(
    (value) => blueprintVariantValues.has(value),
    'Must be one of: worker-sandbox, nx-monorepo, agentic-mcp'
  )
);

export const profileProjectSchema = strictObject({
  id: nonEmptyString,
  slug: optional(nullable(nonEmptyString)),
  name: string(),
  description: nullable(string()),
  url: nullable(safeHttpUrlSchema),
  technologies: array(string()),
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
});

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

export const linkedInProfileSchema = strictObject({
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
export type ProfileLanguage = ZodInfer<typeof profileLanguageSchema>;
export type ProfileContactInfo = ZodInfer<typeof profileContactInfoSchema>;
export type ProfileHonor = ZodInfer<typeof profileHonorSchema>;
export type LinkedInProfile = ZodInfer<typeof linkedInProfileSchema>;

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
