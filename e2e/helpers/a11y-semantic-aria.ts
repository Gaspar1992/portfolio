import { expect, type Page } from '@playwright/test';
import { normalizeSelector } from './a11y-state-matrix';

export type SemanticAriaViolationKind =
  | 'dangling-aria-controls'
  | 'generic-aria-label'
  | 'unmarked-locale-toggle';

export interface SemanticAriaViolation {
  readonly kind: SemanticAriaViolationKind;
  readonly selector: string;
  readonly normalizedSelector: string;
  readonly detail: string;
}

export interface SemanticAriaAuditOptions {
  readonly rootSelector?: string;
}

/**
 * Inspects rendered DOM semantics that automated axe-core rules miss:
 * 1. Dangling `[aria-controls]` IDREFs pointing to non-existent element IDs (WCAG 2.2 SC 4.1.2).
 * 2. Prohibited `aria-label` on generic `<div>` / `<span>` containers without an explicit nameable ARIA role (WCAG 2.2 SC 1.3.1 / 4.1.2).
 * 3. Bare `EN` / `ES` toggle buttons missing `.sr-only` full language names or conditional `[lang]` when differing from `<html lang>` (WCAG 2.2 SC 3.1.2 Technique H58).
 */
export async function auditSemanticAria(
  page: Page,
  options: SemanticAriaAuditOptions = {}
): Promise<SemanticAriaViolation[]> {
  const rawViolations = await page.evaluate((rootSelector) => {
    const root: ParentNode = rootSelector
      ? (document.querySelector(rootSelector) ?? document)
      : document;

    const describeElement = (el: Element): string => {
      const tag = el.tagName.toLowerCase();
      const id = el.id ? `#${el.id}` : '';
      const testId = el.getAttribute('data-testid')
        ? `[data-testid="${el.getAttribute('data-testid')}"]`
        : '';
      const classList =
        typeof el.className === 'string' && el.className.trim().length > 0
          ? `.${el.className.trim().split(/\s+/).slice(0, 3).join('.')}`
          : '';
      return `${tag}${id}${testId}${classList}`;
    };

    const findings: Array<{
      kind: 'dangling-aria-controls' | 'generic-aria-label' | 'unmarked-locale-toggle';
      selector: string;
      detail: string;
    }> = [];

    // 1. Verify every [aria-controls] IDREF resolves to an existing element in document
    const ariaControlsElements = Array.from(root.querySelectorAll('[aria-controls]'));
    for (const el of ariaControlsElements) {
      const rawValue = (el.getAttribute('aria-controls') ?? '').trim();
      const ids = rawValue.split(/\s+/).filter(Boolean);
      const missingIds = ids.filter((id) => document.getElementById(id) === null);
      if (ids.length === 0 || missingIds.length > 0) {
        findings.push({
          kind: 'dangling-aria-controls',
          selector: describeElement(el),
          detail:
            ids.length === 0
              ? 'aria-controls attribute is empty'
              : `aria-controls="${rawValue}" references missing ID(s): ${missingIds.join(', ')}`,
        });
      }
    }

    // 2. Verify no generic <div> or <span> carries aria-label without an explicit nameable ARIA role
    const prohibitedRoles = new Set(['', 'generic', 'none', 'presentation']);
    const genericLabeledElements = Array.from(
      root.querySelectorAll('div[aria-label], span[aria-label]')
    );
    for (const el of genericLabeledElements) {
      const role = (el.getAttribute('role') ?? '').trim().toLowerCase();
      if (prohibitedRoles.has(role)) {
        findings.push({
          kind: 'generic-aria-label',
          selector: describeElement(el),
          detail: `<${el.tagName.toLowerCase()}> has aria-label="${el.getAttribute('aria-label')}" with prohibited/missing role="${role || '(none)'}"`,
        });
      }
    }

    // 3. Verify every EN / ES toggle button exposes a full .sr-only language name and valid conditional lang
    const pageLang = (document.documentElement.getAttribute('lang') ?? 'en')
      .trim()
      .toLowerCase()
      .slice(0, 2);

    const buttons = Array.from(root.querySelectorAll('button'));
    for (const btn of buttons) {
      const clone = btn.cloneNode(true) as HTMLElement;
      for (const srEl of Array.from(clone.querySelectorAll('.sr-only'))) {
        srEl.remove();
      }
      const visibleCode = (clone.textContent ?? '').trim().toUpperCase();
      if (visibleCode !== 'EN' && visibleCode !== 'ES') {
        continue;
      }

      const expectedLang = visibleCode === 'EN' ? 'en' : 'es';
      const expectedFullName = visibleCode === 'EN' ? 'English' : 'Español';
      const srText = Array.from(btn.querySelectorAll('.sr-only'))
        .map((el) => (el.textContent ?? '').trim())
        .join(' ');
      const langAttr = btn.getAttribute('lang')?.trim().toLowerCase() ?? null;

      if (!srText.includes(expectedFullName)) {
        findings.push({
          kind: 'unmarked-locale-toggle',
          selector: describeElement(btn),
          detail: `${visibleCode} button is missing <span class="sr-only"> full language name "${expectedFullName}" (found "${srText}")`,
        });
      }

      if (expectedLang !== pageLang && langAttr !== expectedLang) {
        findings.push({
          kind: 'unmarked-locale-toggle',
          selector: describeElement(btn),
          detail: `${visibleCode} button differs from page lang="${pageLang}" but has lang="${langAttr ?? '(none)'}" instead of "${expectedLang}"`,
        });
      }
    }

    return findings;
  }, options.rootSelector ?? null);

  return rawViolations.map((v) => ({
    ...v,
    normalizedSelector: normalizeSelector(v.selector),
  }));
}

export function formatSemanticAriaViolations(
  contextLabel: string,
  violations: readonly SemanticAriaViolation[]
): string {
  if (violations.length === 0) {
    return `No semantic ARIA violations in [${contextLabel}]`;
  }
  const lines = violations.map(
    (v, index) => `  ${index + 1}. [${v.kind}] ${v.normalizedSelector} — ${v.detail}`
  );
  return `Semantic ARIA violations detected in [${contextLabel}]:\n${lines.join('\n')}`;
}

export async function expectNoSemanticAriaViolations(
  page: Page,
  contextLabel: string,
  options: SemanticAriaAuditOptions = {}
): Promise<void> {
  const violations = await auditSemanticAria(page, options);
  expect(violations, formatSemanticAriaViolations(contextLabel, violations)).toEqual([]);
}
