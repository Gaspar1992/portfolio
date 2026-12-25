import { Component, computed, effect, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import {
  KeyboardNavigationService,
  type LinkedInProfile,
  LocaleService,
  ProfileService,
  UpperCasePipe,
  ViewModeService,
} from '@core';
import {
  FooterComponent,
  KeyboardShortcutsComponent,
  NavigationComponent,
  SectionIndicatorComponent,
} from '@layout';
import { AboutComponent } from '@sections/about/about.component';
import { CertificationsComponent } from '@sections/certifications/certifications.component';
import { ContactComponent } from '@sections/contact/contact.component';
import { EducationComponent } from '@sections/education/education.component';
import { ExperienceComponent } from '@sections/experience/experience.component';
import { HeroComponent } from '@sections/hero/hero.component';
import { ProjectsComponent } from '@sections/projects/projects.component';
import { SkillsComponent } from '@sections/skills/skills.component';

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
    KeyboardShortcutsComponent,
    NavigationComponent,
    UpperCasePipe,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected profileService = inject(ProfileService);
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
  protected readonly singleKeyShortcutsEnabled = computed(
    () => this.keyboardNav.singleKeyShortcutsEnabled?.() ?? true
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
      ? `${themeLabel} • ${appCopy.keysHintPrefix}${this.sections().length} • ?`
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
  private titleService = inject(Title);
  private metaService = inject(Meta);

  constructor() {
    effect(() => {
      const data = this.profile();
      const locale = this.localeService.locale();
      if (data) {
        this.updatePageMetadata(data, locale);
      }
    });
  }

  skipToMainContent(event: Event): void {
    event.preventDefault();
    this.keyboardNav.navigateToSection(0);
    const main = document.getElementById('main-content');
    main?.focus({ preventScroll: true });
  }

  protected formatReelNumber(reel: number): string {
    return String(reel).padStart(2, '0');
  }

  navigateToSection(index: number): void {
    this.keyboardNav.navigateToSection(index);
  }

  rewindToStart(): void {
    this.keyboardNav.navigateToSection(0);
  }

  reloadPage(): void {
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload();
    }
  }

  private updatePageMetadata(profile: LinkedInProfile, locale: 'en' | 'es'): void {
    const name = profile.fullName;
    const headline = profile.headline?.trim() || 'Developer';
    const title = `${name} | ${headline}`;
    const description =
      profile.valueProposition?.trim() || profile.summary?.trim() || `${name} — ${headline}`;

    this.titleService.setTitle(title);

    this.metaService.updateTag({ name: 'description', content: description });
    this.metaService.updateTag({ property: 'og:title', content: title });
    this.metaService.updateTag({ property: 'og:description', content: description });
    this.metaService.updateTag({
      property: 'og:locale',
      content: locale === 'es' ? 'es_ES' : 'en_US',
    });
    this.metaService.updateTag({ name: 'twitter:title', content: title });
    this.metaService.updateTag({ name: 'twitter:description', content: description });
  }
}
