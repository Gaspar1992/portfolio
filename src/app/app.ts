import { isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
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
  OverlayFocusDirective,
  PlaybillDossierService,
  PrintLifecycleService,
  ProfileService,
  type ProfileShell,
  UpperCasePipe,
  ViewModeService,
  WebMcpInspectorService,
} from '@core';
import { CV_PATH_EN, CV_PATH_ES } from '@core/utils/cv-paths';
import { NavigationComponent, SectionIndicatorComponent } from '@layout';
import { FooterComponent } from '@layout/footer/footer.component';
import { KeyboardShortcutsComponent } from '@layout/keyboard-shortcuts/keyboard-shortcuts.component';
import { ReelIndexComponent } from '@layout/reel-index/reel-index.component';
import { AboutComponent } from '@sections/about/about.component';
import { CertificationsComponent } from '@sections/certifications/certifications.component';
import { ContactComponent } from '@sections/contact/contact.component';
import { EducationComponent } from '@sections/education/education.component';
import { ExperienceComponent } from '@sections/experience/experience.component';
import { HeroComponent } from '@sections/hero/hero.component';
import { ProjectsComponent } from '@sections/projects/projects.component';
import { SkillsComponent } from '@sections/skills/skills.component';
import {
  DeferredRetryOutletComponent,
  DeferredViewRetry,
} from '@shared/ui/deferred-view-fallback/deferred-chunk-retry';
import { DeferredViewFallbackComponent } from '@shared/ui/deferred-view-fallback/deferred-view-fallback.component';
import { PlaybillDossierComponent } from '@shared/ui/playbill-dossier/playbill-dossier.component';
import { PlaybillTriggerButtonComponent } from '@shared/ui/playbill-trigger-button/playbill-trigger-button.component';
import { ProductionCreditsComponent } from '@shared/ui/production-credits/production-credits.component';
import { WebMcpInspectorModalComponent } from '@shared/ui/web-mcp-inspector/web-mcp-inspector-modal.component';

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
    DeferredRetryOutletComponent,
    DeferredViewFallbackComponent,
    KeyboardShortcutsComponent,
    OverlayFocusDirective,
    PlaybillDossierComponent,
    PlaybillTriggerButtonComponent,
    ProductionCreditsComponent,
    WebMcpInspectorModalComponent,
    ReelIndexComponent,
    NavigationComponent,
    NgTemplateOutlet,
    UpperCasePipe,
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
  protected readonly sections = computed(() => this.keyboardNav.getAllSections());
  protected readonly currentSectionIndex = this.keyboardNav.currentSectionIndex;
  protected readonly prefetchedSections = computed<ReadonlySet<string>>(
    () => this.keyboardNav.prefetchedSections?.() ?? EMPTY_PREFETCH_SET
  );
  protected readonly singleKeyShortcutsEnabled = computed(
    () => this.keyboardNav.singleKeyShortcutsEnabled?.() ?? true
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
  protected readonly screenHint = computed(() => {
    const themeLabel = this.theme().toUpperCase();
    const appCopy = this.copy().app;
    return this.singleKeyShortcutsEnabled()
      ? `${themeLabel} • ${appCopy.keysHintPrefix}${this.sections().length} • K • ?`
      : `${themeLabel} • ${appCopy.shortcutsOff}`;
  });
  protected readonly totalReelsFormatted = computed(() =>
    this.formatReelNumber(this.sections().length)
  );
  protected readonly currentReelNumber = computed(() =>
    this.formatReelNumber(this.currentSectionIndex() + 1)
  );
  protected readonly currentSectionLabel = computed(
    () => this.sections()[this.currentSectionIndex()]?.label ?? this.sections()[0]?.label ?? ''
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
  private briefResetTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private briefAnnounceTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private idleProfileCallbackId: number | null = null;
  private idleProfileTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;

  protected readonly cvPathEn = CV_PATH_EN;
  protected readonly cvPathEs = CV_PATH_ES;
  protected readonly briefCopied = signal(false);
  protected readonly briefStatusMessage = signal('');
  private readonly reelIndexTriggerRef =
    viewChild<ElementRef<HTMLButtonElement>>('reelIndexTrigger');
  protected readonly reelIndexTriggerEl = computed(
    () => this.reelIndexTriggerRef()?.nativeElement ?? null
  );
  private readonly reelIndexRef = viewChild('reelIndex');
  private readonly keyboardToggleRef = viewChild<ElementRef<HTMLButtonElement>>('keyboardToggle');
  protected readonly keyboardToggleEl = computed(
    () => this.keyboardToggleRef()?.nativeElement ?? null
  );
  private readonly deferDialogRef = viewChild<ElementRef<HTMLDialogElement>>('deferDialog');
  private readonly deferLoadingRef = viewChild<ElementRef<HTMLElement>>('deferLoading');
  protected readonly reelIndexRetryInputs = computed(() => ({
    triggerElement: this.reelIndexTriggerEl(),
  }));
  protected readonly keyboardShortcutsRetryInputs = computed(() => ({
    triggerElement: this.keyboardToggleEl(),
  }));
  protected readonly reelIndexRetry = new DeferredViewRetry(() =>
    import('@layout/reel-index/reel-index.component').then((m) => m.ReelIndexComponent)
  );
  protected readonly isReelIndexMounted = computed(() =>
    Boolean(this.reelIndexRef() || this.reelIndexRetry.component() || this.deferDialogRef())
  );
  protected readonly reelIndexDeferStatusMessage = computed(() =>
    this.isReelIndexOpen() && this.deferLoadingRef() ? this.copy().reelIndex.loadingDialog : ''
  );
  protected readonly keyboardShortcutsRetry = new DeferredViewRetry(() =>
    import('@layout/keyboard-shortcuts/keyboard-shortcuts.component').then(
      (m) => m.KeyboardShortcutsComponent
    )
  );
  protected readonly playbillRetry = new DeferredViewRetry(() =>
    import('@shared/ui/playbill-dossier/playbill-dossier.component').then(
      (m) => m.PlaybillDossierComponent
    )
  );
  protected readonly webMcpInspectorRetry = new DeferredViewRetry(() =>
    import('@shared/ui/web-mcp-inspector/web-mcp-inspector-modal.component').then(
      (m) => m.WebMcpInspectorModalComponent
    )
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

      effect((onCleanup) => {
        const dialog = this.deferDialogRef()?.nativeElement;
        if (!dialog) {
          return;
        }
        if (this.isReelIndexOpen()) {
          if (!dialog.open) {
            dialog.showModal?.();
          }
          const ac = new AbortController();
          const opt = { signal: ac.signal };
          const close = () => this.closeReelIndex();
          dialog.addEventListener(
            'cancel',
            (e) => {
              e.preventDefault();
              close();
            },
            opt
          );
          dialog.addEventListener('click', (e) => e.target === dialog && close(), opt);
          dialog.addEventListener(
            'keydown',
            (e) => !/^(Escape|Tab|k|K)$/.test(e.key) && e.stopPropagation(),
            opt
          );
          onCleanup(() => ac.abort());
        } else if (dialog.open) {
          dialog.close?.();
        }
      });
    }

    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.clearBriefTimers();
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

  protected formatReelNumber(reel: number): string {
    return String(reel).padStart(2, '0');
  }

  protected shouldPrefetchSection(sectionId: string): boolean {
    return this.prefetchedSections().has(sectionId);
  }

  prefetchSection(sectionId: string): void {
    this.keyboardNav.requestSectionPrefetch?.(sectionId);
  }

  navigateToSection(index: number): void {
    this.keyboardNav.navigateToSection(index);
  }

  toggleReelIndex(): void {
    this.keyboardNav.toggleReelIndex?.();
  }

  closeReelIndex(): void {
    this.keyboardNav.closeReelIndex?.();
  }

  prefetchReelIndexData(): void {
    void this.profileService.ensureFullProfileLoaded?.().catch(() => {
      // Deferred sections or dialog open can retry later
    });
  }

  rewindToStart(): void {
    this.keyboardNav.navigateToSection(0);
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

  protected closeWebMcpInspector(): void {
    this.webMcpInspector.close();
  }

  protected retryReelIndex(): void {
    void this.reelIndexRetry.retry();
  }

  protected retryKeyboardShortcuts(): void {
    void this.keyboardShortcutsRetry.retry();
  }

  protected retryPlaybill(): void {
    void this.playbillRetry.retry();
  }

  protected retryWebMcpInspector(): void {
    void this.webMcpInspectorRetry.retry();
  }

  protected modalFallback(v: 'kb' | 'pb' | 'wm', m: 'loading' | 'error') {
    const c = this.copy();
    if (v === 'kb') {
      return {
        id: 'keyboard-panel',
        prefix: 'keyboard-shortcuts-defer',
        kicker: c.keyboardShortcuts.title,
        title: c.keyboardShortcuts.dialogErrorTitle,
        desc: m === 'loading' ? c.keyboardShortcuts.loadingDialog : '',
        close: c.keyboardShortcuts.closeLabel,
        trigger: this.keyboardToggleEl(),
      };
    }
    if (v === 'wm') {
      return {
        id: 'webmcp-inspector-dialog',
        prefix: 'webmcp-inspector-defer',
        kicker: c.webMcpInspector.kicker,
        title: c.webMcpInspector.dialogErrorTitle,
        desc:
          m === 'loading'
            ? c.webMcpInspector.loadingDialog
            : c.webMcpInspector.dialogErrorDescription,
        close: c.webMcpInspector.closeAriaLabel,
        trigger: this.webMcpInspector.triggerElement(),
      };
    }
    return {
      id: 'playbill-dossier-dialog',
      prefix: 'playbill-defer',
      kicker: c.playbill.kicker,
      title: c.playbill.dialogErrorTitle,
      desc: m === 'loading' ? c.playbill.loadingDialog : c.playbill.dialogErrorDescription,
      close: c.playbill.closeAriaLabel,
      trigger: this.playbillService.triggerElement(),
    };
  }

  protected onModalRetry(view: 'kb' | 'pb' | 'wm'): void {
    if (view === 'kb') this.retryKeyboardShortcuts();
    else if (view === 'wm') this.retryWebMcpInspector();
    else this.retryPlaybill();
  }

  protected onModalClose(view: 'kb' | 'pb' | 'wm'): void {
    if (view === 'kb') this.closeKeyboardPanel();
    else if (view === 'wm') this.closeWebMcpInspector();
    else this.closePlaybill();
  }

  async copyRecruiterBrief(): Promise<void> {
    let copied = false;
    try {
      const { RecruiterBriefService } = await import('@core/services/recruiter-brief.service');
      if (this.isDestroyed) return;
      copied = await this.injector.get(RecruiterBriefService).copyBrief(this.shell());
    } catch {
      copied = false;
    }
    if (this.isDestroyed) return;

    this.briefCopied.set(copied);
    this.announceBriefStatus(
      copied
        ? this.copy().contact.recruiterBriefCopiedStatus
        : this.copy().contact.recruiterBriefCopyErrorStatus
    );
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

  private requestProjectBlueprintsForHydration(): void {
    if (this.profileService.requestProjectBlueprints) {
      this.profileService.requestProjectBlueprints();
    } else {
      void this.profileService.ensureProjectBlueprintsLoaded?.().catch(() => {
        // Projects section or explicit load can retry later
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

  private announceBriefStatus(message: string): void {
    this.clearBriefTimers();

    if (this.briefStatusMessage() === message) {
      this.briefStatusMessage.set('');
      this.briefAnnounceTimeoutId = setTimeout(() => {
        this.briefAnnounceTimeoutId = null;
        this.briefStatusMessage.set(message);
      }, 0);
    } else {
      this.briefStatusMessage.set(message);
    }

    this.briefResetTimeoutId = setTimeout(() => {
      this.briefResetTimeoutId = null;
      this.briefCopied.set(false);
      this.briefStatusMessage.set('');
    }, 2000);
  }

  private clearBriefTimers(): void {
    if (this.briefAnnounceTimeoutId !== null) {
      clearTimeout(this.briefAnnounceTimeoutId);
      this.briefAnnounceTimeoutId = null;
    }
    if (this.briefResetTimeoutId !== null) {
      clearTimeout(this.briefResetTimeoutId);
      this.briefResetTimeoutId = null;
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
