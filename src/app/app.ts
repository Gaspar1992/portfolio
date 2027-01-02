import { isPlatformBrowser } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  type ElementRef,
  effect,
  Injector,
  inject,
  PLATFORM_ID,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import {
  getPortfolioUrl,
  KeyboardNavigationService,
  type LinkedInProfile,
  LocaleService,
  PlaybillDossierService,
  PrintLifecycleService,
  ProfileService,
  type ProfileShell,
  ViewModeService,
  WebMcpInspectorService,
} from '@core';
import { NavigationComponent, SectionIndicatorComponent } from '@layout';
import { CinemaScreenChromeComponent } from '@layout/cinema-screen-chrome/cinema-screen-chrome.component';
import { CinemaStageEnvironmentComponent } from '@layout/cinema-stage-environment/cinema-stage-environment.component';
import { CinemaTheEndComponent } from '@layout/cinema-the-end/cinema-the-end.component';
import { DeferredModalsHostComponent } from '@layout/deferred-modals-host/deferred-modals-host.component';
import { FooterComponent } from '@layout/footer/footer.component';
import { AboutComponent } from '@sections/about/about.component';
import { CertificationsComponent } from '@sections/certifications/certifications.component';
import { ContactComponent } from '@sections/contact/contact.component';
import { EducationComponent } from '@sections/education/education.component';
import { ExperienceComponent } from '@sections/experience/experience.component';
import { HeroComponent } from '@sections/hero/hero.component';
import { ProjectsComponent } from '@sections/projects/projects.component';
import { SkillsComponent } from '@sections/skills/skills.component';
import { SectionErrorFallbackComponent } from '@shared/ui/section-fallback/section-error-fallback.component';
import { SectionLoadingFallbackComponent } from '@shared/ui/section-fallback/section-loading-fallback.component';

const EMPTY_PREFETCH_SET: ReadonlySet<string> = new Set();

type DocumentWithModelContext = Document & { modelContext?: unknown };
type NavigatorWithModelContext = Navigator & { modelContext?: unknown };

function isModelContextCandidate(candidate: unknown): boolean {
  if (typeof candidate !== 'object' || candidate === null) {
    return false;
  }
  if (typeof Node !== 'undefined' && candidate instanceof Node) {
    return false;
  }
  if (typeof Window !== 'undefined' && candidate instanceof Window) {
    return false;
  }
  return typeof (candidate as { registerTool?: unknown }).registerTool === 'function';
}

@Component({
  selector: 'app-root',
  imports: [
    HeroComponent,
    AboutComponent,
    ExperienceComponent,
    SkillsComponent,
    EducationComponent,
    ProjectsComponent,
    CertificationsComponent,
    ContactComponent,
    FooterComponent,
    SectionIndicatorComponent,
    CinemaStageEnvironmentComponent,
    CinemaScreenChromeComponent,
    CinemaTheEndComponent,
    DeferredModalsHostComponent,
    SectionLoadingFallbackComponent,
    SectionErrorFallbackComponent,
    NavigationComponent,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected profileService = inject(ProfileService);
  protected shell = this.profileService.shell;
  protected profile = this.profileService.profile;
  protected readonly localeService = inject(LocaleService);
  protected readonly copy = this.localeService.copy;
  protected readonly viewModeService = inject(ViewModeService);
  protected readonly viewMode = this.viewModeService.mode;
  protected readonly isDesktopCinema = this.viewModeService.isDesktopCinema;
  protected readonly theme = this.viewModeService.theme;
  protected readonly effectsPaused = this.viewModeService.effectsPaused;
  private readonly keyboardNav = inject(KeyboardNavigationService);
  protected readonly prefetchedSections = computed<ReadonlySet<string>>(
    () => this.keyboardNav.prefetchedSections?.() ?? EMPTY_PREFETCH_SET
  );
  protected readonly isKeyboardPanelOpen = computed(
    () => this.keyboardNav.isKeyboardPanelOpen?.() ?? false
  );
  protected readonly isReelIndexOpen = computed(
    () => this.keyboardNav.isReelIndexOpen?.() ?? false
  );
  protected readonly viewportOverflowTop = computed(
    () => this.isDesktopCinema() && (this.keyboardNav.activeSlideOverflowTop?.() ?? false)
  );
  protected readonly viewportOverflowBottom = computed(
    () => this.isDesktopCinema() && (this.keyboardNav.activeSlideOverflowBottom?.() ?? false)
  );
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private titleService = inject(Title);
  private metaService = inject(Meta);
  protected readonly playbillService = inject(PlaybillDossierService);
  protected readonly webMcpInspector = inject(WebMcpInspectorService);
  private readonly printLifecycle = inject(PrintLifecycleService);
  protected readonly isPrinting = this.printLifecycle.isPrinting;
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private idleProfileCallbackId: number | null = null;
  private idleProfileTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;

  protected readonly cinemaReelIndexTriggerEl = signal<HTMLButtonElement | null>(null);
  protected readonly reelIndexTriggerEl = computed<HTMLElement | null>(() => {
    this.isDesktopCinema();
    this.isReelIndexOpen();
    const recorded = this.keyboardNav.reelIndexTriggerElement?.();
    if (recorded?.isConnected) {
      return recorded;
    }
    const cinemaTrigger = this.cinemaReelIndexTriggerEl();
    if (cinemaTrigger?.isConnected) {
      return cinemaTrigger;
    }
    return (
      this.document?.querySelector<HTMLElement>('[data-testid="nav-reel-index-trigger"]') ?? null
    );
  });
  private readonly keyboardToggleRef = viewChild<ElementRef<HTMLButtonElement>>('keyboardToggle');
  protected readonly keyboardToggleEl = computed(
    () => this.keyboardToggleRef()?.nativeElement ?? null
  );
  protected readonly isReelIndexMounted = signal(false);
  protected readonly reelIndexDeferStatusMessage = signal('');
  protected readonly hasRequestedModal = computed(
    () =>
      this.isReelIndexOpen() ||
      this.isKeyboardPanelOpen() ||
      this.playbillService.hasOpened() ||
      this.webMcpInspector.hasOpened()
  );
  protected readonly hasOpenModal = computed(
    () =>
      this.isReelIndexOpen() ||
      this.isKeyboardPanelOpen() ||
      this.playbillService.isOpen() ||
      this.webMcpInspector.isOpen()
  );

  constructor() {
    effect(() => {
      const data = this.shell();
      const locale = this.localeService.locale();
      if (data) {
        this.updatePageMetadata(data, locale);
      }
    });

    if (isPlatformBrowser(this.platformId)) {
      if (this.hasModelContextSupport()) {
        void this.registerWebMcpTools();
      }

      afterNextRender(() => {
        this.scheduleIdleProfileHydration();
      });

      effect(() => {
        const prefetched = this.prefetchedSections();
        if (prefetched.size > 0) {
          untracked(() => {
            this.requestFullProfileForHydration();
            if (prefetched.has('projects')) {
              this.requestProjectBlueprintsForHydration();
            }
          });
        }
      });

      effect(() => {
        if (this.isPrinting()) {
          untracked(() => {
            this.requestFullProfileForHydration();
            this.requestProjectBlueprintsForHydration();
          });
        }
      });
    }

    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.clearIdleProfileSchedule();
    });
  }

  skipToMainContent(event: Event): void {
    event.preventDefault();
    this.keyboardNav.navigateToSection(0, 'smooth', undefined, undefined, 'push', {
      focusTarget: false,
    });
    const main = document.getElementById('main-content');
    main?.focus({ preventScroll: true });
  }

  protected shouldPrefetchSection(sectionId: string): boolean {
    return this.prefetchedSections().has(sectionId);
  }

  protected toggleKeyboardPanel(): void {
    this.keyboardNav.isKeyboardPanelOpen?.update((open) => !open);
  }

  protected closeKeyboardPanel(): void {
    this.keyboardNav.isKeyboardPanelOpen?.set(false);
  }

  protected closePlaybill(): void {
    this.playbillService.close();
  }

  protected closeReelIndex(): void {
    this.keyboardNav.closeReelIndex?.();
  }

  protected closeActiveModal(): void {
    if (this.isReelIndexOpen()) this.closeReelIndex();
    if (this.isKeyboardPanelOpen()) this.closeKeyboardPanel();
    if (this.playbillService.isOpen()) this.closePlaybill();
    if (this.webMcpInspector.isOpen()) this.webMcpInspector.close();
  }

  private requestFullProfileForHydration(): void {
    this.clearIdleProfileSchedule();
    if (this.profileService.requestFullProfile) {
      this.profileService.requestFullProfile();
    } else {
      void this.profileService.ensureFullProfileLoaded?.().catch(() => {
        // Deferred sections or explicit loadProfile() can retry later
      });
    }
  }

  private scheduleIdleProfileHydration(): void {
    if (this.isDestroyed || typeof window === 'undefined') {
      return;
    }

    const run = (): void => {
      this.idleProfileCallbackId = null;
      this.idleProfileTimeoutId = null;
      if (this.isDestroyed) {
        return;
      }
      this.requestFullProfileForHydration();
    };

    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: IdleRequestCallback, options?: IdleRequestOptions) => number;
    };

    if (typeof idleWindow.requestIdleCallback === 'function') {
      this.idleProfileCallbackId = idleWindow.requestIdleCallback(() => run(), { timeout: 2000 });
    } else {
      this.idleProfileTimeoutId = setTimeout(run, 200);
    }
  }

  private clearIdleProfileSchedule(): void {
    if (this.idleProfileCallbackId !== null && typeof window !== 'undefined') {
      const idleWindow = window as Window & { cancelIdleCallback?: (handle: number) => void };
      idleWindow.cancelIdleCallback?.(this.idleProfileCallbackId);
      this.idleProfileCallbackId = null;
    }
    if (this.idleProfileTimeoutId !== null) {
      clearTimeout(this.idleProfileTimeoutId);
      this.idleProfileTimeoutId = null;
    }
  }

  private requestProjectBlueprintsForHydration(): void {
    if (this.profileService.requestProjectBlueprints) {
      this.profileService.requestProjectBlueprints();
    } else {
      void this.profileService.ensureProjectBlueprintsLoaded?.().catch(() => {
        // Projects section or explicit load can retry later
      });
    }
  }

  private hasModelContextSupport(): boolean {
    try {
      const docContext = (this.document as DocumentWithModelContext)?.modelContext;
      if (isModelContextCandidate(docContext)) {
        return true;
      }
    } catch {
      // Guard against DOM clobbering or throwing property getters
    }

    try {
      if (typeof navigator !== 'undefined') {
        const navContext = (navigator as NavigatorWithModelContext)?.modelContext;
        if (isModelContextCandidate(navContext)) {
          return true;
        }
      }
    } catch {
      // Guard against privacy extensions or throwing property getters
    }

    return false;
  }

  private async registerWebMcpTools(): Promise<void> {
    try {
      const { WebMcpService } = await import('@core/services/web-mcp.service');
      if (this.isDestroyed) {
        return;
      }
      this.injector.get(WebMcpService).registerTools();
    } catch {
      // Ignore chunk load errors in experimental WebMCP browser runtimes
    }
  }

  reloadPage(): void {
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload();
    }
  }

  private updatePageMetadata(profile: ProfileShell | LinkedInProfile, locale: 'en' | 'es'): void {
    const name = profile.fullName;
    const headline = profile.headline?.trim() || 'Developer';
    const title = `${name} | ${headline}`;
    const summary = 'summary' in profile ? profile.summary?.trim() : undefined;
    const description = profile.valueProposition?.trim() || summary || `${name} — ${headline}`;
    const portfolioUrl = getPortfolioUrl(locale);

    this.titleService.setTitle(title);

    for (const [attr, key, content] of [
      ['name', 'description', description],
      ['name', 'language', locale === 'es' ? 'Spanish' : 'English'],
      ['property', 'og:title', title],
      ['property', 'og:description', description],
      ['property', 'og:url', portfolioUrl],
      ['property', 'og:locale', locale === 'es' ? 'es_ES' : 'en_US'],
      ['name', 'twitter:title', title],
      ['name', 'twitter:description', description],
    ] as const) {
      this.metaService.updateTag({ [attr]: key, content });
    }

    this.updateJsonLdMetadata(headline, description, locale);
  }

  private updateJsonLdMetadata(headline: string, description: string, locale: 'en' | 'es'): void {
    const script = this.document?.querySelector<HTMLScriptElement>(
      'script[type="application/ld+json"]'
    );
    if (!script?.textContent) {
      return;
    }

    try {
      const parsed = JSON.parse(script.textContent) as {
        '@graph'?: Array<Record<string, unknown>>;
      };
      const graph = Array.isArray(parsed?.['@graph']) ? parsed['@graph'] : [];
      let changed = false;

      for (const node of graph) {
        if (node?.['@type'] === 'Person') {
          node['jobTitle'] = headline;
          node['description'] = description;
          changed = true;
        } else if (node?.['@type'] === 'WebSite') {
          node['inLanguage'] = locale;
          node['description'] = `${headline} — ${description}`;
          changed = true;
        }
      }

      if (changed) {
        script.textContent = JSON.stringify(parsed, null, 2).replace(
          /[<>&\u2028\u2029]/g,
          (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`
        );
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
}
