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
  ViewContainerRef,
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
import { DEFAULT_ROLE_FOCUS } from '@core/utils/role-lens';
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

          <div class="hero-role-lens-slot">
            <ng-container #roleLensHost />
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

      .hero-role-lens-slot { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 58px; }
      .hero-subtitle { font: italic 1.25rem/1.35 var(--font-heading); margin-top: 0.75rem; }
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

      @media (max-width: 600px) {
        .hero-role-lens-slot { min-height: 117px; }
      }

      @media (max-width: 480px) {
        .hero-section { padding: calc(var(--nav-height, var(--nav-height-mobile)) + 0.35rem) 1rem 1rem; }
        .film-badge, .hero-title, .divider-deco { margin-bottom: 0.4rem; }
        .divider-deco { margin-top: 0.35rem; }
        .divider-icon { width: 30px; }
        .hero-subtitle { margin-top: 0.35rem; font-size: 1.05rem; }
        .hero-value-proposition { margin: 0.35rem auto 0.45rem; font-size: 0.88rem; line-height: 1.4; }
        .hero-location { margin-top: 0.3rem; }
        .hero-proof-strip { margin-top: 0.45rem; padding: 0.4rem 0; }
        .hero-proof-label { font-size: 0.55rem; letter-spacing: 0.1em; }
        .hero-actions { margin-top: 0.6rem; gap: 0.5rem; }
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
  readonly displayedValueProposition = computed(() => {
    const focus = this.roleFocus();
    if (focus !== DEFAULT_ROLE_FOCUS) {
      return this.copy().hero.roleLensDescriptions[focus];
    }
    return this.shell()?.valueProposition ?? null;
  });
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
  private roleLensHost = viewChild('roleLensHost', { read: ViewContainerRef });
  private keyboardNav = inject(KeyboardNavigationService);
  private platformId = inject(PLATFORM_ID);
  private destroyRef = inject(DestroyRef);

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
    });
  }

  ngAfterViewInit(): void {
    void import('./hero-role-lens.component').then(({ HeroRoleLensComponent }) => {
      if (this.isDestroyed) return;
      this.roleLensHost()?.createComponent(HeroRoleLensComponent);
    });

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
