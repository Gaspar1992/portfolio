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

@Component({
  selector: 'app-hero',
  imports: [UpperCasePipe],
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
              class="hero-proof-strip"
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
                    <span class="hero-proof-label">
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
              class="btn-deco btn-gold"
              data-testid="hero-cv-link"
              (click)="openPlaybill($event)"
            >
              <span>{{ copy().hero.downloadCv }}<span class="sr-only">{{ copy().nav.downloadCvPdfSr }}</span></span>
            </a>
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

      <button
        type="button"
        class="scroll-indicator"
        (click)="navigateToSection('about')"
        data-testid="hero-scroll-button"
      >
        <span class="camera-focus" aria-hidden="true">
          <span class="focus-bracket focus-bracket--tl"></span>
          <span class="focus-bracket focus-bracket--tr"></span>
          <span class="focus-bracket focus-bracket--bl"></span>
          <span class="focus-bracket focus-bracket--br"></span>
          <span class="recording-symbol">▶</span>
        </span>
        <span class="scroll-label">{{ copy().hero.scroll }}</span>
        <span class="sr-only">{{ copy().hero.scrollToAboutSr }}</span>
      </button>
    </section>
  `,
  styles: [
    `
      .hero-section {
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        position: relative;
        padding: calc(var(--nav-height) + 1rem) 2rem 2rem;
      }

      .hero-content {
        max-width: 800px;
        margin-inline: auto;
      }

      .film-badge {
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
      }

      .film-year {
        font-family: var(--font-display);
        font-size: 0.9rem;
        letter-spacing: 0.3em;
        color: var(--color-gold-text);
        border: 1px solid var(--color-gold);
        padding: 0.3rem 1rem;
      }

      .film-label {
        font-family: var(--font-display);
        font-size: 0.7rem;
        letter-spacing: 0.5em;
        color: var(--color-black-soft);
      }

      .hero-title {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        min-width: 0;
        max-width: 100%;
      }

      .title-line {
        display: block;
        min-width: 0;
        max-width: 100%;
      }

      .title-accent {
        color: var(--color-gold);
        font-weight: 900;
      }

      .hero-subtitle {
        font-family: var(--font-heading);
        font-size: 1.3rem;
        font-style: italic;
        color: var(--color-black-soft);
        margin-top: 1rem;
      }

      .hero-value-proposition {
        max-width: 38rem;
        margin-inline: auto;
        margin-block: 0.75rem 1rem;
        font-family: var(--font-body);
        font-size: clamp(0.95rem, 1.4vw, 1.1rem);
        line-height: 1.55;
        color: var(--ink-muted);
      }

      .hero-location {
        font-family: var(--font-display);
        font-size: 0.85rem;
        letter-spacing: 0.22em;
        color: var(--color-bronze);
        margin-top: 0.75rem;
      }

      .hero-proof-strip {
        list-style: none;
        padding: 0.75rem 0;
        margin: 1rem auto 0;
        max-width: 38rem;
        width: 100%;
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        border-block: 1px solid color-mix(in srgb, var(--color-gold), transparent 40%);
      }

      .hero-proof-item {
        display: flex;
        position: relative;

        &:not(:first-child)::before {
          content: "";
          position: absolute;
          inset-inline-start: 0;
          inset-block: 0.2rem;
          width: 1px;
          background: color-mix(in srgb, var(--color-gold), transparent 60%);
          pointer-events: none;
        }
      }

      .hero-proof-btn {
        width: 100%;
        min-height: 44px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.25rem;
        padding: 0.35rem 0.75rem;
        border: 0;
        border-radius: 0;
        background: transparent;
        color: inherit;
        cursor: pointer;
        transition: background-color var(--transition-fast);

        &:hover {
          background: color-mix(in srgb, var(--color-gold), transparent 88%);
        }

        &:focus-visible {
          outline: var(--focus-ring-width, 3px) solid var(--focus-ring-color, var(--color-gold));
          outline-offset: -3px;
          background: color-mix(in srgb, var(--color-gold), transparent 88%);
        }
      }

      .hero-proof-value {
        font-family: var(--font-display);
        font-size: clamp(1.35rem, 2.2vw, 1.75rem);
        font-weight: 700;
        line-height: 1.05;
        letter-spacing: 0.06em;
        color: var(--color-gold-text);
      }

      .hero-proof-label {
        font-family: var(--font-display);
        font-size: 0.62rem;
        font-weight: 600;
        letter-spacing: 0.18em;
        text-transform: uppercase;
        color: var(--color-bronze);
        line-height: 1.3;
      }

      .hero-proof-arrow {
        display: inline-block;
        color: var(--color-gold-text);
        transition: transform var(--transition-fast);
      }

      .hero-proof-btn:hover .hero-proof-arrow,
      .hero-proof-btn:focus-visible .hero-proof-arrow {
        transform: translate(2px, -2px);
      }

      @media (prefers-reduced-motion: reduce) {
        .hero-proof-btn,
        .hero-proof-arrow {
          transition: none;
        }

        .hero-proof-btn:hover .hero-proof-arrow,
        .hero-proof-btn:focus-visible .hero-proof-arrow {
          transform: none;
        }
      }

      :host-context([data-effects-paused="true"]) {
        .hero-proof-btn,
        .hero-proof-arrow {
          transition: none;
        }

        .hero-proof-btn:hover .hero-proof-arrow,
        .hero-proof-btn:focus-visible .hero-proof-arrow {
          transform: none;
        }
      }

      .hero-actions {
        display: flex;
        gap: 1.25rem 1rem;
        justify-content: center;
        flex-wrap: wrap;
        margin-top: 1.35rem;
      }

      .scroll-indicator {
        position: static;
        margin-top: clamp(1.5rem, 3vh, 2.5rem);
        padding: 0.5rem 1rem;
        border: 0;
        background: transparent;
        cursor: pointer;
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
        color: inherit;
      }

      .scroll-indicator:focus-visible {
        outline: var(--focus-ring-width, 3px) solid var(--focus-ring-color, var(--color-gold));
        outline-offset: var(--focus-ring-offset, 3px);
      }

      .scroll-indicator:hover .focus-bracket,
      .scroll-indicator:focus-visible .focus-bracket {
        opacity: 1;
      }

      .scroll-indicator .scroll-label {
        font-family: var(--font-display);
        font-size: 0.7rem;
        letter-spacing: 0.3em;
        color: var(--color-bronze);
      }

      .camera-focus {
        position: relative;
        width: 40px;
        height: 40px;
        display: flex;
        align-items: center;
        justify-content: center;
        margin-bottom: 0.5rem;
      }

      .focus-bracket {
        position: absolute;
        width: 10px;
        height: 10px;
        border: 1.5px solid var(--color-gold);
        opacity: 0.6;
      }

      .focus-bracket--tl {
        top: 0;
        left: 0;
        border-right: none;
        border-bottom: none;
      }
      .focus-bracket--tr {
        top: 0;
        right: 0;
        border-left: none;
        border-bottom: none;
      }
      .focus-bracket--bl {
        bottom: 0;
        left: 0;
        border-right: none;
        border-top: none;
      }
      .focus-bracket--br {
        bottom: 0;
        right: 0;
        border-left: none;
        border-top: none;
      }

      .recording-symbol {
        color: var(--color-gold);
        font-size: 1.2rem;
        padding-left: 2px;

        @media (prefers-reduced-motion: no-preference) {
          animation: recBlink 1.5s ease-in-out infinite;
          animation-play-state: var(--ambient-play-state, running);
        }
      }

      .hero-section.hero-offscreen .recording-symbol {
        animation-play-state: paused;
      }

      @keyframes recBlink {
        0%,
        100% {
          opacity: 0.2;
          transform: scale(0.9);
        }
        50% {
          opacity: 1;
          transform: scale(1.1);
        }
      }

      .btn-deco {
        min-height: 48px;
        min-width: min(200px, 100%);
        max-width: 100%;
        line-height: 1.25;

        span:not(.sr-only) {
          position: relative;
          z-index: 2;
        }
      }

      @media (max-width: 768px) {
        .hero-actions {
          flex-direction: column;
          align-items: center;
          gap: 0.75rem;
        }

        .btn-deco {
          width: 100%;
          max-width: 100%;
          min-height: 48px;
          padding: 0.7rem 1.25rem;
          font-size: 0.78rem;
          letter-spacing: 0.1em;
        }

        .scroll-indicator {
          margin-top: 1.5rem;
        }

        h1 {
          font-size: 2.5rem;
        }
      }

      @media (max-width: 480px) {
        .hero-section {
          padding: calc(var(--nav-height-mobile, 3.5rem) + 0.65rem) 1rem 1.5rem;
        }

        .film-badge {
          gap: 0.25rem;
          margin-bottom: 0.75rem;
        }

        .film-year {
          font-size: 0.8rem;
          padding: 0.2rem 0.85rem;
        }

        .hero-title {
          gap: 0.25rem;
          margin-bottom: 0.75rem;
        }

        .divider-deco {
          margin-block: 0.75rem;
        }

        .divider-deco .divider-icon {
          width: 30px;
        }

        .hero-subtitle {
          font-size: 1.12rem;
          margin-top: 0.35rem;
          margin-bottom: 0.45rem;
        }

        .hero-value-proposition {
          margin-block: 0.4rem 0.55rem;
          font-size: 0.92rem;
          line-height: 1.45;
        }

        .hero-location {
          font-size: 0.78rem;
          letter-spacing: 0.16em;
          margin-top: 0.4rem;
        }

        .hero-proof-strip {
          margin-top: 0.65rem;
          padding: 0.5rem 0;
        }

        .hero-proof-btn {
          padding: 0.25rem 0.35rem;
          gap: 0.15rem;
        }

        .hero-proof-value {
          font-size: 1.2rem;
        }

        .hero-proof-label {
          font-size: 0.55rem;
          letter-spacing: 0.1em;
        }

        .hero-actions {
          margin-top: 0.85rem;
          gap: 0.65rem;
        }

        .btn-deco {
          padding: 0.65rem 1rem;
          font-size: 0.75rem;
          letter-spacing: 0.08em;
        }

        .scroll-indicator {
          margin-top: 1rem;
        }

        h1 {
          font-size: 1.9rem;
        }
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
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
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
