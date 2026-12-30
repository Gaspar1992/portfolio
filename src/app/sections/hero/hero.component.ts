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
  KeyboardNavigationService,
  LocaleService,
  PlaybillDossierService,
  ProfileService,
  UpperCasePipe,
} from '@core';

import { HeroScrollIndicatorComponent } from './hero-scroll-indicator.component';

@Component({
  selector: 'app-hero',
  imports: [HeroScrollIndicatorComponent, UpperCasePipe],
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

          <p
            class="hero-subtitle"
            role="doc-subtitle"
            data-testid="hero-headline"
          >
            {{ shell()?.headline }}
          </p>

          @if (shell()?.valueProposition; as valueProp) {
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
                    <span class="hero-proof-label deco-kicker deco-kicker--bronze">
                      {{ metric.label }}
                      <span class="hero-proof-arrow" aria-hidden="true">↗</span>
                    </span>
                    <span class="sr-only"> — {{ getProofMetricActionSr(metric.id) }}</span>
                  </button>
                </li>
              }
            </ul>
          }

          <div class="hero-actions mt-4" data-testid="hero-actions">
            <a
              [href]="cvPath()"
              download
              class="btn-deco btn-gold hero-cv-link"
              data-testid="hero-cv-link"
            >
              <svg
                class="hero-cv-icon"
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
              >
                <path
                  d="M8 2.5v8.5m0 0l-3.5-3.5M8 11l3.5-3.5M3 13.5h10"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                ></path>
              </svg>
              <span>{{ copy().hero.downloadCv }}<span class="sr-only">{{ copy().nav.downloadCvPdfSr }}</span></span>
            </a>
            <button
              type="button"
              (click)="openPlaybill($event)"
              class="btn-deco"
              data-testid="hero-playbill-btn"
            >
              <span>{{ copy().footer.openPlaybill }}</span>
            </button>
            <button
              type="button"
              (click)="navigateToSection('projects')"
              class="btn-deco"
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
      .hero-proof-arrow { transition: transform 0.15s; }

      .hero-actions { display: flex; gap: 1rem 0.9rem; justify-content: center; flex-wrap: wrap; margin-top: 1.2rem; }
      .hero-cv-link { gap: 0.45rem; }
      .hero-cv-icon { width: 0.85rem; height: 0.85rem; flex-shrink: 0; }
      @media (prefers-reduced-motion: reduce) { .hero-proof-arrow { transform: none !important; } }

      .btn-deco { min-height: 48px; min-width: min(190px, 100%); line-height: 1.25; }

      @media (max-width: 768px) {
        .hero-actions { flex-direction: column; align-items: center; gap: 0.55rem; margin-top: 0.85rem; }
        .btn-deco { width: 100%; padding: 0.65rem 1.25rem; font-size: 0.78rem; letter-spacing: 0.1em; }
        h1 { font-size: clamp(1.9rem, 6vw, 2.5rem); }
      }

      @media (max-width: 480px) {
        .hero-section { padding: calc(var(--nav-height-mobile) + 0.5rem) 1rem 1.25rem; }
        .film-badge, .hero-title, .divider-deco { margin-bottom: 0.55rem; }
        .divider-deco { margin-top: 0.55rem; }
        .divider-icon { width: 30px; }
        .hero-proof-strip { margin-top: 0.6rem; padding: 0.5rem 0; }
        .hero-proof-btn { padding: 0.3rem 0.25rem; }
        .hero-proof-label { letter-spacing: 0.08em; }
      }
    `,
  ],
})
export class HeroComponent implements AfterViewInit {
  private readonly localeService = inject(LocaleService);
  private readonly profileService = inject(ProfileService);
  private readonly envInjector = inject(EnvironmentInjector);
  readonly copy = this.localeService.copy;
  readonly cvPath = this.localeService.cvPath;
  shell = this.profileService.shell;
  readonly locationDisplay = computed(() => formatLocationDisplay(this.shell()));
  readonly proofMetrics = computed(() =>
    computeShellHeroProofMetrics(this.shell(), new Date(), this.localeService.locale())
  );
  protected isHeroVisible = signal(true);
  private heroSection = viewChild<ElementRef<HTMLElement>>('heroSection');
  private keyboardNav = inject(KeyboardNavigationService);
  private readonly playbillService = inject(PlaybillDossierService);
  private platformId = inject(PLATFORM_ID);
  private destroyRef = inject(DestroyRef);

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

  openPlaybill(event: MouseEvent): void {
    this.playbillService.open({
      tab: 'brief',
      trigger: event.currentTarget instanceof HTMLElement ? event.currentTarget : null,
    });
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
  }

  async activateProofMetric(metricId: HeroProofMetric['id']): Promise<void> {
    this.prefetchProofTarget(metricId);
    const { SectionHighlightService } = await import('@core/services/section-highlight.service');
    const highlightService = this.envInjector.get(SectionHighlightService);

    if (metricId === 'featured-productions') {
      const featuredIds =
        this.profileService
          .profile?.()
          ?.projects.filter((project) => project.featured === true)
          .map((project) => project.id) ?? [];
      const itemIds = featuredIds.length > 0 ? featuredIds : ['proj-004', 'proj-005', 'proj-006'];
      highlightService.highlightAndNavigate({
        section: 'projects',
        itemIds,
        focusItemId: itemIds[0],
      });
      return;
    }

    if (metricId === 'architect-since') {
      highlightService.highlightAndNavigate({
        section: 'experience',
        itemIds: ['exp-001'],
        focusItemId: 'exp-001',
      });
      return;
    }

    const experienceIds = this.profileService.profile?.()?.experience.map((exp) => exp.id) ?? [];
    const itemIds =
      experienceIds.length > 0
        ? experienceIds
        : ['exp-001', 'exp-002', 'exp-003', 'exp-004', 'exp-005', 'exp-006'];
    highlightService.highlightAndNavigate({
      section: 'experience',
      itemIds,
      focusItemId: itemIds[0],
    });
  }
}
