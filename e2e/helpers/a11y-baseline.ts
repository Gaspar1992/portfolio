import type {
  A11yStateName,
  AxeViolationNodeDiagnostic,
  ComputedContrastFailure,
} from './a11y-state-matrix';

/**
 * Tracked baseline allowlist for pre-existing WCAG 2.2 defects recorded in the
 * initial live audit.
 *
 * Guardrail policy:
 * - Entries MUST only be removed as component fixes land (shrinking toward 0).
 * - Any NEW or unlisted violation immediately fails CI with full diagnostics.
 * - Run with `STRICT_A11Y_GATE=1` to bypass this allowlist and enforce zero defects.
 */
export function isStrictA11yGateEnabled(): boolean {
  return process.env.STRICT_A11Y_GATE === '1';
}

const CLASSIC_AND_MOBILE_LABEL_MISMATCH_SELECTORS: readonly string[] = [
  'button[aria-label="View my work experience"]',
  '.btn-gold',
  'article[aria-labelledby="project-proj-001"] > .project-links[data-testid="project-links"] > .btn-deco[data-testid="project-link"][target="_blank"]',
  'article[aria-labelledby="project-proj-003"] > .project-links[data-testid="project-links"] > .btn-deco[data-testid="project-link"][target="_blank"]',
  'a[aria-label="View LinkedIn profile"]',
  'a[aria-label="View GitHub profile"]',
];

/**
 * Known pre-existing axe-core violations (35 total nodes across 6 states,
 * all WCAG 2.2 SC 2.5.3 `label-content-name-mismatch`).
 */
export const KNOWN_AXE_VIOLATIONS: Readonly<
  Record<A11yStateName, Readonly<Record<string, readonly string[]>>>
> = {
  'cinema-sepia-desktop': {
    'label-content-name-mismatch': [
      '.view-mode-toggle',
      'button[aria-label="View my work experience"]',
      '.btn-gold',
    ],
  },
  'cinema-noir-desktop': {
    'label-content-name-mismatch': [
      '.noir-toggle',
      '.view-mode-toggle',
      'button[aria-label="View my work experience"]',
      '.btn-gold',
    ],
  },
  'classic-sepia-desktop': {
    'label-content-name-mismatch': [
      '.view-mode-toggle',
      ...CLASSIC_AND_MOBILE_LABEL_MISMATCH_SELECTORS,
    ],
  },
  'classic-noir-desktop': {
    'label-content-name-mismatch': [
      '.noir-toggle',
      '.view-mode-toggle',
      ...CLASSIC_AND_MOBILE_LABEL_MISMATCH_SELECTORS,
    ],
  },
  'mobile-cinema-sepia': {
    'label-content-name-mismatch': [...CLASSIC_AND_MOBILE_LABEL_MISMATCH_SELECTORS],
  },
  'mobile-cinema-noir': {
    'label-content-name-mismatch': ['.noir-toggle', ...CLASSIC_AND_MOBILE_LABEL_MISMATCH_SELECTORS],
  },
};

const SEPIA_FULL_PAGE_INCOMPLETE_CONTRAST_SELECTORS: readonly string[] = [
  '.film-year',
  '.divider-icon > span',
  '.btn-gold > span',
  'time[datetime="2018-09-01"]',
  'article[aria-labelledby="edu-edu-001"] > .diploma-corner--tl.diploma-corner',
  'article[aria-labelledby="edu-edu-001"] > .diploma-corner--tr.diploma-corner',
  'article[aria-labelledby="edu-edu-001"] > .diploma-corner--bl.diploma-corner',
  'article[aria-labelledby="edu-edu-001"] > .diploma-corner--br.diploma-corner',
  'time[datetime="2012-09-01"]',
  'article[aria-labelledby="edu-edu-002"] > .diploma-corner--tl.diploma-corner',
  'article[aria-labelledby="edu-edu-002"] > .diploma-corner--tr.diploma-corner',
  'article[aria-labelledby="edu-edu-002"] > .diploma-corner--bl.diploma-corner',
  'article[aria-labelledby="edu-edu-002"] > .diploma-corner--br.diploma-corner',
  'span[aria-hidden="true"]',
  'article[aria-labelledby="cert-cert-001"] > .cert-medallion[aria-hidden="true"] > .medallion-text',
  'article[aria-labelledby="cert-cert-002"] > .cert-medallion[aria-hidden="true"] > .medallion-text',
  'article[aria-labelledby="cert-cert-003"] > .cert-medallion[aria-hidden="true"] > .medallion-text',
  'article[aria-labelledby="cert-cert-004"] > .cert-medallion[aria-hidden="true"] > .medallion-text',
];

/**
 * Known pre-existing computed contrast failures on elements flagged as
 * `incomplete` by axe-core `color-contrast` due to pseudo-element overlays
 * (WCAG 2.2 SC 1.4.3).
 */
export const KNOWN_INCOMPLETE_CONTRAST_FAILURES: Readonly<
  Record<A11yStateName, readonly string[]>
> = {
  'cinema-sepia-desktop': ['.divider-icon > span', '.btn-gold > span'],
  'cinema-noir-desktop': [],
  'classic-sepia-desktop': SEPIA_FULL_PAGE_INCOMPLETE_CONTRAST_SELECTORS,
  'classic-noir-desktop': [],
  'mobile-cinema-sepia': SEPIA_FULL_PAGE_INCOMPLETE_CONTRAST_SELECTORS,
  'mobile-cinema-noir': [],
};

export function filterBaselineAxeViolations(
  stateName: A11yStateName,
  violations: readonly AxeViolationNodeDiagnostic[]
): AxeViolationNodeDiagnostic[] {
  if (isStrictA11yGateEnabled()) {
    return [...violations];
  }

  const allowedByRule = KNOWN_AXE_VIOLATIONS[stateName];
  return violations.filter((violation) => {
    const allowedSelectors = allowedByRule[violation.ruleId];
    return !allowedSelectors?.includes(violation.normalizedSelector);
  });
}

export function filterBaselineContrastFailures(
  stateName: A11yStateName,
  failures: readonly ComputedContrastFailure[]
): ComputedContrastFailure[] {
  if (isStrictA11yGateEnabled()) {
    return [...failures];
  }

  const allowedSelectors = KNOWN_INCOMPLETE_CONTRAST_FAILURES[stateName];
  return failures.filter((failure) => !allowedSelectors.includes(failure.normalizedSelector));
}
