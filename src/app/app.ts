import { Component, effect, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import {
  KeyboardNavigationService,
  type LinkedInProfile,
  ProfileService,
  UpperCasePipe,
  ViewModeService,
} from '@core';
import { KeyboardShortcutsComponent } from '@layout/keyboard-shortcuts/keyboard-shortcuts.component';
import { NavigationComponent } from '@layout/navigation/navigation.component';
import { SectionIndicatorComponent } from '@layout/section-indicator/section-indicator.component';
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
  protected readonly viewModeService = inject(ViewModeService);
  protected readonly viewMode = this.viewModeService.mode;
  protected readonly isDesktopCinema = this.viewModeService.isDesktopCinema;
  protected readonly theme = this.viewModeService.theme;
  protected readonly effectsPaused = this.viewModeService.effectsPaused;
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private titleService = inject(Title);
  private metaService = inject(Meta);

  constructor() {
    effect(() => {
      const data = this.profile();
      if (data) {
        this.updatePageMetadata(data);
      }
    });
  }

  skipToMainContent(event: Event): void {
    event.preventDefault();
    this.keyboardNav.navigateToSection(0);
  }

  rewindToStart(): void {
    this.keyboardNav.navigateToSection(0);
  }

  private updatePageMetadata(profile: LinkedInProfile): void {
    const name = profile.fullName;
    const headline = profile.headline || 'Developer';

    // Update title
    this.titleService.setTitle(`${name} | ${headline}`);

    // Update meta description
    const description = `Portfolio of ${name} - ${headline} with a passion for building exceptional digital experiences`;
    this.metaService.updateTag({ name: 'description', content: description });
  }
}
