import { isPlatformBrowser } from '@angular/common';
import {
  type AfterViewInit,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  EnvironmentInjector,
  inject,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import {
  computeShellHeroProofMetrics,
  formatLocationDisplay,
  type HeroProofMetric,
  isArchitectRoleTitle,
  KeyboardNavigationService,
  LocaleService,
  ProfileService,
  RoleLensService,
  UpperCasePipe,
} from '@core';
import {
  DEFAULT_ROLE_FOCUS,
  getRoleFocusLabel,
  getRoleFocusOptions,
  type RecruiterRoleFocus,
} from '@core/utils/role-lens';
import { PlaybillTriggerButtonComponent } from '@shared/ui/playbill-trigger-button/playbill-trigger-button.component';

import { HeroScrollIndicatorComponent } from './hero-scroll-indicator.component';

export interface ProofMetricLabelParts {
  leadingText: string;
  trailingWord: string;
}

export function splitProofMetricLabel(label: string): ProofMetricLabelParts {
  const trimmed = label.trim();
  if (!trimmed) {
    return { leadingText: '', trailingWord: '' };
  }
  const match = /^(.*\S)\s+(\S+)$/.exec(trimmed);
  if (!match) {
    return { leadingText: '', trailingWord: trimmed };
  }
  return {
    leadingText: match[1],
    trailingWord: match[2],
  };
}

@Component({
  selector: 'app-hero',
  imports: [HeroScrollIndicatorComponent, PlaybillTriggerButtonComponent, UpperCasePipe],
  template: `
    <section
      #heroSection
      class="hero-section"
      [class.hero-offscreen]="!isHeroVisible()"
      id="hero"
      [attr.aria-label]="copy().hero.sectionAriaLabel"
      data-testid="hero-section"
    >
      <div class="container">
        <div class="hero-content text-center">
          <div class="film-badge mb-4" aria-hidden="true">
            <span class="film-year">MCMXXVI</span>
            <span class="film-label">{{ copy().hero.presents }}</span>
          </div>

          <h1 class="hero-title" data-testid="hero-title">
            <span class="title-line">{{
              shell()?.firstName | uppercase
            }}</span>
            <span class="title-line title-accent">{{
              shell()?.lastName | uppercase
            }}</span>
          </h1>

          <div class="divider-deco mb-4" aria-hidden="true">
            <div class="divider-icon">
              <span>✦</span>
            </div>
          </div>

          <div class="hero-role-lens" data-testid="hero-role-lens">
            <span class="hero-role-heading deco-kicker deco-kicker--bronze">{{
              copy().hero.roleLensHeading
            }}</span>
            <div class="hero-role-controls">
              <!-- biome-ignore lint/a11y/useSemanticElements: Preserves Art Deco segmented control while exposing an accessible group -->
              <div
                class="hero-role-group deco-segmented"
                role="group"
                [attr.aria-label]="copy().hero.roleLensGroupAriaLabel"
                data-testid="hero-role-group"
              >
                @for (option of roleOptions(); track option.id) {
                  <button
                    type="button"
                    class="hero-role-btn deco-segmented-btn"
                    [class.is-active]="roleFocus() === option.id"
                    [attr.aria-pressed]="roleFocus() === option.id"
                    [attr.data-testid]="'hero-role-' + option.id"
                    (click)="selectRoleFocus(option.id)"
                  >
                    {{ option.label }}
                  </button>
                }
              </div>
              <button
                type="button"
                class="hero-role-copy-btn deco-btn deco-btn--compact print-hidden"
                [class.is-copied]="copyLinkState() === 'copied'"
                [class.is-failed]="copyLinkState() === 'failed'"
                [attr.aria-label]="copy().hero.roleLensCopyAriaPrefix + activeRoleLabel()"
                data-testid="hero-role-copy-link"
                (click)="copyRoleLensLink()"
              >
                <svg
                  class="hero-role-copy-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.9"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  @if (copyLinkState() === 'copied') {
                    <polyline points="20 6 9 17 4 12"></polyline>
                  } @else {
                    <rect x="9" y="9" width="13" height="13" rx="1"></rect>
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                  }
                </svg>
                <span>{{ copyLinkButtonLabel() }}</span>
              </button>
            </div>
            <span
              class="sr-only"
              role="status"
              aria-live="polite"
              aria-atomic="true"
              data-testid="hero-role-status"
            >{{ roleStatusMessage() }}</span>
          </div>

          <p
            class="hero-subtitle"
            role="doc-subtitle"
            data-testid="hero-headline"
          >
            {{ shell()?.headline }}
          </p>

          @if (displayedValueProposition(); as valueProp) {
            <p
              class="hero-value-proposition"
              data-testid="hero-value-proposition"
            >
              {{ valueProp }}
            </p>
          }

          @if (locationDisplay(); as locationText) {
            <div class="hero-location" data-testid="hero-location">
              <span class="location-icon" aria-hidden="true">◆</span>
              <span>{{ locationText }}</span>
            </div>
          }

          @if (proofMetrics().length > 0) {
            <ul
              class="hero-proof-strip deco-list"
              [attr.aria-label]="copy().hero.proofStripAriaLabel"
              data-testid="hero-proof-strip"
            >
              @for (metric of proofMetrics(); track metric.id) {
                <li
                  class="hero-proof-item"
                  [attr.data-testid]="'hero-proof-' + metric.id"
                >
                  <button
                    type="button"
                    class="hero-proof-btn"
                    [attr.data-testid]="'hero-proof-btn-' + metric.id"
                    (mouseenter)="prefetchProofTarget(metric.id)"
                    (focus)="prefetchProofTarget(metric.id)"
                    (click)="activateProofMetric(metric.id)"
                  >
                    <span class="hero-proof-value">{{ metric.value }}</span>
                    <span class="hero-proof-label deco-kicker deco-kicker--bronze"
                      >@if (metric.leadingText) {{{ metric.leadingText }} }<span
                        class="hero-proof-label-tail"
                        >{{ metric.trailingWord }}<span class="hero-proof-arrow print-hidden" aria-hidden="true">↗</span></span
                      ></span
                    >
                    <span class="sr-only"> — {{ getProofMetricActionSr(metric.id) }}</span>
                  </button>
                </li>
              }
            </ul>
          }

          <div class="hero-actions mt-4" data-testid="hero-actions">
            <app-playbill-trigger-button
              tab="cv"
              buttonClass="btn-deco btn-gold hero-cta-btn"
              testId="hero-cv-link"
            >
              <span>{{ copy().hero.downloadCv }}</span>
            </app-playbill-trigger-button>
            <button
              type="button"
              (click)="navigateToSection('projects')"
              class="btn-deco hero-cta-btn"
              data-testid="hero-projects-link"
            >
              <span>{{ copy().hero.exploreProjects }}</span>
            </button>
          </div>
        </div>
      </div>

      <app-hero-scroll-indicator
        [paused]="!isHeroVisible()"
        (scrollRequested)="navigateToSection('about')"
      />
    </section>
  `,
  styles: [
    `
      :host { --g: var(--color-gold); --gt: var(--color-gold-text); }

      .hero-section, .film-badge, .hero-title, .hero-proof-btn { display: flex; flex-direction: column; align-items: center; }
      .hero-proof-btn { border: 0; background: 0; color: inherit; cursor: pointer; }
      .film-year, .film-label, .hero-location, .hero-proof-value { font-family: var(--font-display); }
      .film-year, .hero-proof-value, .hero-proof-arrow { color: var(--gt); }
      .film-label, .hero-subtitle { color: var(--color-black-soft); }
      .hero-value-proposition, .hero-proof-strip { max-width: 38rem; }

      .hero-section { min-height: 100vh; justify-content: center; position: relative; padding: calc(var(--nav-height) + 1rem) 1.5rem 2rem; }
      .hero-content { max-width: 800px; margin: 0 auto; }
      .film-badge, .hero-title { gap: 0.4rem; }
      .film-year { font-size: 0.85rem; letter-spacing: 0.3em; border: 1px solid var(--g); padding: 0.25rem 0.9rem; }
      .film-label { font-size: 0.7rem; letter-spacing: 0.5em; }
      .title-accent { color: var(--g); font-weight: 900; }

      .hero-subtitle { font: italic 1.25rem/1.35 var(--font-heading); margin-top: 0.75rem; }
      .hero-role-lens { display: flex; flex-direction: column; align-items: center; gap: 0.4rem; margin: 0.2rem auto; }
      .hero-role-controls, .hero-role-group { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; }
      .hero-role-controls { gap: 0.5rem; }
      .hero-role-btn { padding: 0.4rem 0.72rem; }
      .hero-role-btn + .hero-role-btn { border-left: 1px solid var(--border-control-gold); }
      .hero-role-copy-btn {
        background: var(--surface-elevated); color: var(--ink-accent);
        &.is-copied { background: var(--accent-gold-fill); color: var(--ink-on-accent); border-color: var(--accent-gold-strong); }
        &.is-failed { background: var(--color-error); color: var(--color-on-dark); border-color: var(--color-error); }
      }
      .hero-role-copy-icon { width: 0.85rem; height: 0.85rem; }
      @media (max-width: 1024px), (pointer: coarse) {
        .hero-role-btn, .hero-role-copy-btn { min-height: 44px; min-width: 44px; }
      }
      @media (max-width: 600px) { .hero-role-btn + .hero-role-btn { border-left: 0; } }
      .hero-value-proposition { margin: 0.65rem auto 0.9rem; font-size: clamp(0.92rem, 1.4vw, 1.1rem); line-height: 1.55; color: var(--ink-muted); }
      .hero-location { font-size: 0.82rem; letter-spacing: 0.2em; color: var(--color-bronze); margin-top: 0.6rem; }

      .hero-proof-strip {
        padding: 0.65rem 0; margin: 0.85rem auto 0; width: 100%;
        display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
        border-block: 1px solid color-mix(in srgb, var(--g), transparent 40%);
      }

      .hero-proof-item { display: flex; position: relative; }
      .hero-proof-item + .hero-proof-item::before { content: ""; position: absolute; inset: 0.2rem auto 0.2rem 0; width: 1px; background: color-mix(in srgb, var(--g), transparent 60%); }

      .hero-proof-btn {
        width: 100%; min-height: 44px; justify-content: center; gap: 0.2rem; padding: 0.3rem 0.5rem; transition: 0.15s;
        &:is(:hover, :focus-visible) { background: color-mix(in srgb, var(--g), transparent 88%); .hero-proof-arrow { transform: translate(2px, -2px); } }
        &:focus-visible { outline-offset: -3px; }
      }

      .hero-proof-value { font-size: clamp(1.2rem, 2.2vw, 1.75rem); font-weight: 700; line-height: 1.05; letter-spacing: 0.06em; }
      .hero-proof-label { font-size: 0.6rem; letter-spacing: 0.15em; line-height: 1.3; }
      .hero-proof-label-tail { display: inline-flex; align-items: baseline; gap: 0.25em; white-space: nowrap; }
      .hero-proof-arrow { display: inline-block; transition: transform 0.15s; }

      .hero-actions { display: flex; gap: 1.25rem 1rem; justify-content: center; flex-wrap: wrap; margin-top: 1.2rem; }
      @media (prefers-reduced-motion: reduce) { .hero-proof-arrow { transform: none !important; } }

      @media (max-width: 768px) {
        .hero-actions { flex-direction: column; align-items: center; gap: 0.75rem; }
        h1 { font-size: clamp(1.9rem, 6vw, 2.5rem); }
      }

      @media (max-width: 480px) {
        .hero-section { padding: calc(var(--nav-height, var(--nav-height-mobile)) + 0.65rem) 1rem 1.5rem; }
        .film-badge, .hero-title, .divider-deco { margin-bottom: 0.75rem; }
        .divider-deco { margin-top: 0.75rem; }
        .divider-icon { width: 30px; }
        .hero-proof-label { font-size: 0.55rem; letter-spacing: 0.1em; }
      }
    `,
  ],
})
export class HeroComponent implements AfterViewInit {
  private readonly localeService = inject(LocaleService);
  private readonly profileService = inject(ProfileService);
  private readonly roleLensService = inject(RoleLensService);
  private readonly envInjector = inject(EnvironmentInjector);
  readonly copy = this.localeService.copy;
  shell = this.profileService.shell;
  readonly roleFocus = this.roleLensService.roleFocus;
  readonly roleOptions = computed(() => getRoleFocusOptions(this.localeService.locale()));
  readonly activeRoleLabel = computed(() =>
    getRoleFocusLabel(this.roleFocus(), this.localeService.locale())
  );
  readonly displayedValueProposition = computed(() => {
    const focus = this.roleFocus();
    if (focus !== DEFAULT_ROLE_FOCUS) {
      return this.copy().hero.roleLensDescriptions[focus];
    }
    return this.shell()?.valueProposition ?? null;
  });
  readonly copyLinkState = signal<'idle' | 'copied' | 'failed'>('idle');
  readonly roleStatusMessage = signal('');
  readonly copyLinkButtonLabel = computed(() => {
    const state = this.copyLinkState();
    const heroCopy = this.copy().hero;
    if (state === 'copied') return heroCopy.roleLensCopied;
    if (state === 'failed') return heroCopy.roleLensCopyFailed;
    return heroCopy.roleLensCopyLink;
  });
  private copyResetTimerId: ReturnType<typeof setTimeout> | null = null;
  private statusAnnounceTimerId: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;
  readonly locationDisplay = computed(() => formatLocationDisplay(this.shell()));
  readonly proofMetrics = computed(() =>
    computeShellHeroProofMetrics(this.shell(), new Date(), this.localeService.locale()).map(
      (metric) => ({
        ...metric,
        ...splitProofMetricLabel(metric.label),
      })
    )
  );
  protected isHeroVisible = signal(true);
  private heroSection = viewChild<ElementRef<HTMLElement>>('heroSection');
  private keyboardNav = inject(KeyboardNavigationService);
  private platformId = inject(PLATFORM_ID);
  private destroyRef = inject(DestroyRef);

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.clearRoleTimers();
    });
  }

  selectRoleFocus(roleFocus: RecruiterRoleFocus): void {
    this.roleLensService.setRoleFocus(roleFocus);
    const label = getRoleFocusLabel(roleFocus, this.localeService.locale());
    this.announceRoleStatus(`${this.copy().hero.roleLensStatusPrefix}${label}`);
  }

  async copyRoleLensLink(): Promise<void> {
    const targetUrl = this.roleLensService.buildShareableUrl(this.localeService.locale());
    if (!targetUrl) {
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(targetUrl);
        if (this.isDestroyed) return;
        this.copyLinkState.set('copied');
        this.announceRoleStatus(this.copy().hero.roleLensCopiedStatus, 2000);
        return;
      } catch {
        if (this.isDestroyed) return;
      }
    }

    this.copyLinkState.set('failed');
    this.announceRoleStatus(this.copy().hero.roleLensCopyErrorStatus, 4000);
  }

  private announceRoleStatus(message: string, resetCopyStateMs?: number): void {
    this.clearRoleTimers();
    if (this.roleStatusMessage() === message) {
      this.roleStatusMessage.set('');
      this.statusAnnounceTimerId = setTimeout(() => {
        this.statusAnnounceTimerId = null;
        this.roleStatusMessage.set(message);
      }, 0);
    } else {
      this.roleStatusMessage.set(message);
    }

    if (resetCopyStateMs !== undefined) {
      this.copyResetTimerId = setTimeout(() => {
        this.copyResetTimerId = null;
        this.copyLinkState.set('idle');
      }, resetCopyStateMs);
    }
  }

  private clearRoleTimers(): void {
    if (this.statusAnnounceTimerId !== null) {
      clearTimeout(this.statusAnnounceTimerId);
      this.statusAnnounceTimerId = null;
    }
    if (this.copyResetTimerId !== null) {
      clearTimeout(this.copyResetTimerId);
      this.copyResetTimerId = null;
    }
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId) || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const sectionEl = this.heroSection()?.nativeElement;
    if (!sectionEl) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          this.isHeroVisible.set(entry.isIntersecting);
        }
      },
      { threshold: 0 }
    );

    observer.observe(sectionEl);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  navigateToSection(sectionId: string): void {
    const sections = this.keyboardNav.getAllSections();
    const index = sections.findIndex((s) => s.id === sectionId);
    if (index !== -1) {
      this.keyboardNav.navigateToSection(index);
    }
  }

  getProofMetricActionSr(metricId: HeroProofMetric['id']): string {
    const heroCopy = this.copy().hero;
    switch (metricId) {
      case 'experience-years':
        return heroCopy.proofExperienceActionSr;
      case 'architect-since':
        return heroCopy.proofArchitectActionSr;
      case 'featured-productions':
        return heroCopy.proofProjectsActionSr;
    }
  }

  prefetchProofTarget(metricId: HeroProofMetric['id']): void {
    const targetSection = metricId === 'featured-productions' ? 'projects' : 'experience';
    this.keyboardNav.requestSectionPrefetch?.(targetSection);
    this.profileService.requestFullProfile?.();
  }

  async activateProofMetric(metricId: HeroProofMetric['id']): Promise<void> {
    const targetSection = metricId === 'featured-productions' ? 'projects' : 'experience';
    this.keyboardNav.requestSectionPrefetch?.(targetSection);

    const existingProfile = this.profileService.profile?.() ?? null;
    const profilePromise = existingProfile
      ? Promise.resolve(existingProfile)
      : (this.profileService.ensureFullProfileLoaded?.().catch(() => null) ??
        Promise.resolve(null));

    const [{ SectionHighlightService }, resolvedProfile] = await Promise.all([
      import('@core/services/section-highlight.service'),
      profilePromise,
    ]);
    const highlightService = this.envInjector.get(SectionHighlightService);
    const profile = resolvedProfile ?? this.profileService.profile?.() ?? null;

    if (metricId === 'featured-productions') {
      const { isFeaturedProject } = await import('@core/utils/profile-curation.mjs');
      const itemIds = (profile?.projects ?? [])
        .filter((project) => isFeaturedProject(project))
        .map((project) => project.id);
      highlightService.highlightAndNavigate({
        section: 'projects',
        itemIds,
        focusItemId: itemIds[0],
      });
      return;
    }

    if (metricId === 'architect-since') {
      const itemIds = (profile?.experience ?? [])
        .filter((exp) => isArchitectRoleTitle(exp.title))
        .map((exp) => exp.id);
      highlightService.highlightAndNavigate({
        section: 'experience',
        itemIds,
        focusItemId: itemIds[0],
      });
      return;
    }

    const itemIds = (profile?.experience ?? []).map((exp) => exp.id);
    highlightService.highlightAndNavigate({
      section: 'experience',
      itemIds,
      focusItemId: itemIds[0],
    });
  }
}
