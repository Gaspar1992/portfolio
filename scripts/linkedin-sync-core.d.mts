import type {
  OrphanedEditorialKeys,
  ProfileEditorialOverrides,
} from '../src/app/core/utils/profile-merge.mjs';

export const DEFAULT_MAX_PROFILE_AGE_DAYS: number;
export const ALERT_ISSUE_TITLE: string;
export const ALERT_ISSUE_MARKER: string;
export const TRACKED_FIELDS: readonly string[];

export interface SyncTelemetry {
  liveFields: string[];
  fallbackFields: string[];
  liveCount: number;
  fallbackCount: number;
  totalTrackedFields: number;
}

export interface FreshnessResult {
  referenceTimestamp: string | null;
  profileSyncedAt: string | null;
  ageDays: number | null;
  maxAgeDays: number;
  isStale: boolean;
  reason: string | null;
}

export interface ValidationResult {
  valid: boolean;
  item: Record<string, unknown> | null;
  matchedHandle: string | null;
  errorStatus: 'provider-plan-blocked' | 'validation-failed' | null;
  errors: string[];
}

export interface MapProfileResult {
  profile: Record<string, unknown>;
  hasChanges: boolean;
  changedFields: string[];
  telemetry: SyncTelemetry;
}

export interface SyncOrphanedEditorialKeys extends OrphanedEditorialKeys {
  byLocale?: Record<string, OrphanedEditorialKeys>;
}

export interface SyncReport {
  ok: boolean;
  status: string;
  provider?: string;
  profile: Record<string, unknown> | null;
  hasChanges: boolean;
  changedFields: string[];
  matchedHandle: string | null;
  telemetry: SyncTelemetry;
  freshness: FreshnessResult;
  verifiedAt: string | null;
  orphanedEditorialKeys?: SyncOrphanedEditorialKeys | null;
  errors: string[];
  pullRequestOpened?: boolean;
  pullRequestNumber?: number | string | null;
  alertAction?: string | null;
}

export function cleanString(value: unknown): string | null;
export function sanitizeSecret(text: string, secret?: string): string;
export function sanitizeDiagnosticText(text: unknown, maxLength?: number): string;
export function wrapInCodeFence(text: string, language?: string): string;
export function extractLinkedInHandle(value: unknown): string | null;
export function toIsoDate(value: unknown): string | null;
export function stripSyncTimestamp<T extends Record<string, unknown>>(profile: T): T;
export function isProviderPlanBlockedError(
  message: unknown,
  item?: Record<string, unknown> | null
): boolean;

export function validateApifyPayload(
  items: unknown,
  existing: Record<string, unknown>,
  expectedProfileUrl?: string | null,
  options?: { providerLabel?: string }
): ValidationResult;

export function mapApifyProfile(
  raw: Record<string, unknown>,
  existing: Record<string, unknown>,
  options?: { now?: Date; metaSource?: string; metaNote?: string }
): MapProfileResult;

export function evaluateProfileFreshness(
  profile: Record<string, unknown>,
  options?: { now?: Date; maxAgeDays?: number; verifiedAt?: string | null }
): FreshnessResult;

export function processApifySync(
  items: unknown,
  existing: Record<string, unknown>,
  options?: {
    now?: Date;
    maxAgeDays?: number;
    expectedProfileUrl?: string | null;
    provider?: string;
    providerLabel?: string;
    metaSource?: string;
    metaNote?: string;
    editorial?: ProfileEditorialOverrides | null;
    editorialEs?: ProfileEditorialOverrides | null;
    editorials?: Record<string, ProfileEditorialOverrides | null> | null;
  }
): SyncReport;

export const processProviderSync: typeof processApifySync;

export function formatSyncSummary(report: Partial<SyncReport>): string;
export function formatAlertIssueBody(
  report: Partial<SyncReport>,
  options?: { runUrl?: string | null }
): string;
