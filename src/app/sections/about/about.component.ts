import { Component, computed, inject } from '@angular/core';
import {
  KeyboardNavigationService,
  LocaleService,
  type ProfileAboutManifesto,
  type ProfileAboutManifestoPillar,
  type ProfileAboutManifestoTargetSection,
  ProfileService,
  type ProfileSkill,
} from '@core';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import { formatSkillDisplayLabel } from '@core/utils/profile-curation.mjs';
import { SectionCopyLinkComponent } from '@layout/section-copy-link/section-copy-link.component';
import {
  SectionAsyncStateComponent,
  type SectionAsyncStateMode,
} from '@shared/ui/section-async-state/section-async-state.component';

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'] as const;

const GENERIC_SKILL_EXCLUSIONS = new Set([
  'front-end development',
  'front-end engineering',
  'html',
  'css',
  'cascading style sheets (css)',
]);
@Component({
  selector: 'app-about',
  imports: [SectionAsyncStateComponent, SectionCopyLinkComponent],
  template: `
    <section
      class="section-transition about-section"
      id="about"
      aria-labelledby="about-title"
      role="region"
      data-testid="about-section"
    >
      <div class="container">
        <div class="corner-deco about-shell">
          <div class="card-deco about-card">
          <div class="section-heading-row">
            <h2 class="text-center" id="about-title">{{ copy().about.title }}</h2>
            <app-section-copy-link
              sectionId="about"
              [sectionLabel]="copy().about.title" />
          </div>

          <div class="divider-deco mb-4" aria-hidden="true">
            <div class="divider-icon">
              <span>◆</span>
            </div>
          </div>

          <app-section-async-state
            [mode]="asyncStateMode()"
            [sectionTitle]="copy().about.title"
            [retrying]="isLoading()"
            variant="compact"
            focusTargetId="about-title"
            (retry)="retryLoad()"
          />

          @if (asyncStateMode() !== 'error' && asyncStateMode() !== 'loading') {
          <div class="about-content">
            <div class="about-portrait" data-testid="about-portrait">
              <figure
                class="film-frame portrait-frame"
                [attr.aria-label]="copy().about.portraitAriaLabel"
              >
                @if (profile()?.profilePictureUrl) {
                  <picture>
                    <source
                      type="image/webp"
                      srcset="profile-photo-small.webp 300w, profile-photo-medium.webp 500w, profile-photo-large.webp 800w"
                      sizes="180px"
                    />
                    <source
                      type="image/jpeg"
                      srcset="profile-photo-small.jpg 300w, profile-photo-medium.jpg 500w, profile-photo-large.jpg 800w"
                      sizes="180px"
                    />
                    <img
                      [src]="profile()?.profilePictureUrl"
                      [alt]="copy().about.photoAltPrefix + (profile()?.fullName ?? '')"
                      class="portrait-image"
                      width="180"
                      height="270"
                      loading="lazy"
                      decoding="async"
                      role="img"
                      data-testid="about-portrait-image"
                    />
                  </picture>
                } @else {
                  <div
                    class="portrait-placeholder"
                    role="img"
                    [attr.aria-label]="copy().about.initialsAriaLabel"
                    data-testid="about-portrait-placeholder"
                  >
                    <span class="portrait-initials" aria-hidden="true">
                      {{ getInitials(profile()?.fullName ?? '') }}
                    </span>
                  </div>
                }
              </figure>
            </div>

            <article
              class="about-text"
              [attr.aria-label]="copy().about.bioAriaLabel"
              data-testid="about-biography"
            >
              @if (firstParagraph(); as firstPara) {
                @if (summaryParagraphs().length > 0) {
                  <p class="quote-deco">{{ firstPara }}</p>
                } @else {
                  <p class="about-summary">{{ firstPara }}</p>
                }
              }

              @for (paragraph of summaryParagraphs(); track $index) {
                <p class="about-narrative">{{ paragraph }}</p>
              }

              <ul
                class="about-tags"
                [attr.aria-label]="copy().about.topSkillsAriaLabel"
                data-testid="about-skills"
              >
                @for (skill of topSkills(); track skill.name) {
                  <li class="about-tag-item">
                    <button
                      type="button"
                      class="tag-deco about-skill-btn"
                      [attr.aria-label]="formatSkillLabel(skill.name) + copy().about.skillEvidenceAriaSuffix"
                      (click)="selectSkill(skill.name)"
                      data-testid="about-skill-tag"
                    >
                      <span>{{ formatSkillLabel(skill.name) }}</span>
                      <span class="about-skill-arrow" aria-hidden="true">→</span>
                    </button>
                  </li>
                }
              </ul>
            </article>
          </div>

          @if (aboutManifesto(); as manifesto) {
            @if (manifesto.pillars.length > 0) {
              <div
                class="about-manifesto"
                role="region"
                [attr.aria-label]="copy().about.manifestoAriaLabel"
                data-testid="about-manifesto"
              >
                <div class="manifesto-pillars-grid">
                  @for (pillar of manifesto.pillars; track pillar.title) {
                    <article class="manifesto-pillar" data-testid="about-manifesto-pillar">
                      <div class="manifesto-pillar-body">
                        <h3 class="manifesto-pillar-title">
                          <span class="manifesto-pillar-numeral" aria-hidden="true"
                            >{{ getRomanNumeral($index) }} ·
                          </span>
                          <span>{{ pillar.title }}</span>
                        </h3>
                        <p class="manifesto-pillar-summary">{{ pillar.summary }}</p>
                      </div>
                      <a
                        class="manifesto-pillar-link"
                        [href]="getPillarHref(pillar)"
                        [attr.aria-label]="getPillarLinkAriaLabel(pillar)"
                        (click)="navigateToSection($event, pillar.targetSection, pillar.targetSubPath)"
                        data-testid="about-manifesto-link"
                      >
                        <span>{{ getPillarLinkLabel(pillar) }}</span>
                        <span class="manifesto-link-arrow" aria-hidden="true">→</span>
                      </a>
                    </article>
                  }
                </div>
              </div>
            }

            @if (manifesto.collaboration; as collaboration) {
              <div
                class="about-collaboration"
                role="region"
                [attr.aria-label]="copy().about.collaborationAriaLabel"
                data-testid="about-collaboration"
              >
                <div class="about-collaboration-copy">
                  <h3 class="about-collaboration-heading">{{ collaboration.heading }}</h3>
                  <ul class="about-collaboration-modes" data-testid="about-collaboration-modes">
                    @for (mode of collaboration.modes; track mode) {
                      <li class="about-collaboration-mode">{{ mode }}</li>
                    }
                  </ul>
                </div>
                <a
                  class="btn-deco about-collaboration-cta"
                  [href]="'#' + collaboration.targetSection"
                  [attr.aria-label]="getCollaborationCtaAriaLabel(collaboration.ctaLabel, collaboration.targetSection)"
                  (click)="navigateToSection($event, collaboration.targetSection)"
                  data-testid="about-collaboration-cta"
                >
                  <span>{{ collaboration.ctaLabel }}</span>
                  <span class="manifesto-link-arrow" aria-hidden="true">→</span>
                </a>
              </div>
            }
          }
          }
          </div>
        </div>
      </div>
    </section>
  `,
  styles: [
    `
      .about-shell {
        position: relative;
      }

      .about-card {
        padding: clamp(1.5rem, 5vw, 3rem);
      }

      .about-content {
        display: grid;
        grid-template-columns: 200px 1fr;
        gap: clamp(2rem, 5vw, 3.5rem);
        align-items: start;
      }

      .portrait-image {
        width: 100%;
        height: 100%;
        object-fit: cover;
        object-position: center top;
        display: block;
        filter: sepia(0.42) saturate(0.7) contrast(1.05) brightness(0.98);
      }

      @media (prefers-reduced-motion: no-preference) {
        .portrait-image {
          transition: filter 0.35s ease;
        }
      }

      .portrait-frame {
        position: relative;
        width: 180px;
        height: 270px;
        overflow: hidden;
        border: 3px solid var(--color-black);
        padding: 4px;
        background: var(--color-white);
        box-shadow:
          0 0 0 1px var(--color-gold),
          inset 0 0 20px rgba(0, 0, 0, 0.1);
      }

      .portrait-frame::after {
        content: "";
        position: absolute;
        inset: 4px;
        pointer-events: none;
        background: radial-gradient(
          ellipse at center,
          transparent 52%,
          rgba(42, 30, 14, 0.28) 100%
        );
      }

      .portrait-frame:hover .portrait-image,
      .portrait-frame:focus .portrait-image,
      .portrait-frame:focus-within .portrait-image {
        filter: none;
      }

      .portrait-placeholder {
        width: 100%;
        height: 100%;
        background: linear-gradient(
          135deg,
          var(--color-cream-dark),
          var(--color-cream)
        );
        display: grid;
        place-items: center;
      }

      .portrait-initials {
        font-family: var(--font-display);
        font-size: 3rem;
        font-weight: 900;
        color: var(--color-gold);
      }

      .about-summary {
        font-size: 1.05rem;
        line-height: 1.75;
        color: var(--color-text);
        margin-block-end: 1rem;
      }

      .about-text .quote-deco {
        font-family: var(--font-heading);
        font-size: clamp(1.15rem, 2.4vw, 1.4rem);
        font-style: italic;
        line-height: 1.55;
        text-align: start;
        color: var(--ink-primary);
        border-inline-start: 2px solid var(--border-control-gold);
        padding: 0.25rem 0 0.25rem 1.4rem;
        margin-block: 0 1.25rem;
      }

      .about-text .quote-deco::before {
        position: static;
        display: block;
        content: "“";
        font-family: var(--font-display);
        font-size: 2.5rem;
        line-height: 0.7;
        margin-block-end: 0.35rem;
        color: var(--accent-gold);
        opacity: 0.65;
      }

      .about-text .quote-deco::after {
        content: none;
      }

      .about-narrative {
        font-size: 1.02rem;
        line-height: 1.75;
        color: var(--ink-secondary);
        margin-block-end: 1.25rem;
      }

      .about-tags {
        list-style: none;
        padding: 0;
        margin: 1.5rem 0 0;
        display: flex;
        flex-wrap: wrap;
        gap: 0.1rem;
      }

      .about-tag-item {
        display: inline-flex;
      }

      .about-skill-btn {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        cursor: pointer;
        appearance: none;

        &:focus-visible {
          outline: 2px solid var(--accent-gold-strong);
          outline-offset: 2px;
        }

        &:hover .about-skill-arrow,
        &:focus-visible .about-skill-arrow {
          transform: translateX(2px);
          opacity: 1;
        }
      }

      .about-skill-arrow {
        font-size: 0.72rem;
        line-height: 1;
        opacity: 0.72;
        transition:
          transform var(--transition-fast),
          opacity var(--transition-fast);
      }

      .about-manifesto {
        margin-block-start: clamp(2rem, 4vw, 2.75rem);
        padding-block-start: clamp(1.75rem, 3.5vw, 2.5rem);
        border-block-start: 1px solid var(--border-control-gold);
      }

      .manifesto-pillars-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: clamp(1.1rem, 2.5vw, 1.75rem);
      }

      .manifesto-pillar {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 1.25rem;
        padding: 1.4rem 1.35rem;
        background: var(--surface-elevated);
        border: 1px solid var(--border-control-gold);
      }

      .manifesto-pillar-body {
        min-width: 0;
      }

      .manifesto-pillar-title {
        font-family: var(--font-display);
        font-size: 0.95rem;
        font-weight: 600;
        letter-spacing: 0.08em;
        line-height: 1.45;
        text-transform: uppercase;
        color: var(--ink-primary);
        margin-block-end: 0.65rem;
      }

      .manifesto-pillar-numeral {
        color: var(--ink-accent);
      }

      .manifesto-pillar-summary {
        font-family: var(--font-body);
        font-size: 0.92rem;
        line-height: 1.65;
        color: var(--ink-secondary);
        margin-block-end: 0;
      }

      .manifesto-pillar-link {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
        width: fit-content;
        font-family: var(--font-display);
        font-size: 0.74rem;
        font-weight: 600;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: var(--ink-accent);
        text-decoration: none;
        border-block-end: 1px solid var(--border-control-gold);
        padding-block-end: 0.2rem;
        transition:
          color var(--transition-fast),
          border-color var(--transition-fast);

        &:hover,
        &:focus-visible {
          color: var(--ink-primary);
          border-block-end-color: var(--ink-primary);
        }

        &:focus-visible {
          outline: var(--focus-ring-width) solid var(--focus-ring-color);
          outline-offset: var(--focus-ring-offset);
        }

        &:hover .manifesto-link-arrow,
        &:focus-visible .manifesto-link-arrow {
          transform: translateX(3px);
        }
      }

      .manifesto-link-arrow {
        font-size: 0.85em;
        line-height: 1;
        transition: transform var(--transition-fast);
      }

      .about-collaboration {
        margin-block-start: clamp(2rem, 4vw, 2.5rem);
        padding-block-start: clamp(1.5rem, 3vw, 2rem);
        border-block-start: 1px solid var(--border-control-gold);
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 1.25rem 2rem;
      }

      .about-collaboration-copy {
        min-width: 0;
        flex: 1 1 280px;
      }

      .about-collaboration-heading {
        font-family: var(--font-display);
        font-size: 0.85rem;
        font-weight: 600;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: var(--ink-accent);
        margin-block-end: 0.45rem;
      }

      .about-collaboration-modes {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.25rem 0;
        font-family: var(--font-body);
        font-size: 1rem;
        line-height: 1.6;
        color: var(--ink-primary);
      }

      .about-collaboration-mode {
        display: inline-flex;
        align-items: center;

        & + &::before {
          content: "·";
          margin-inline: 0.6rem;
          color: var(--accent-gold);
        }
      }

      .about-collaboration-cta {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.55rem;
        padding: 0.85rem 1.5rem;
        font-size: 0.78rem;
        letter-spacing: 0.14em;
        border: 1.5px solid var(--ink-primary);
        background: var(--surface-elevated);
        color: var(--ink-primary);
        flex-shrink: 0;
        text-decoration: none;

        &:hover,
        &:focus-visible {
          background: var(--ink-primary);
          color: var(--surface-elevated);
          border-color: var(--ink-primary);
        }

        &:focus-visible {
          outline: var(--focus-ring-width) solid var(--focus-ring-color);
          outline-offset: var(--focus-ring-offset);
        }

        &:hover .manifesto-link-arrow,
        &:focus-visible .manifesto-link-arrow {
          transform: translateX(3px);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .about-skill-btn,
        .about-skill-btn:hover,
        .about-skill-arrow,
        .about-skill-btn:hover .about-skill-arrow,
        .about-skill-btn:focus-visible .about-skill-arrow,
        .manifesto-pillar-link,
        .manifesto-link-arrow,
        .manifesto-pillar-link:hover .manifesto-link-arrow,
        .manifesto-pillar-link:focus-visible .manifesto-link-arrow,
        .about-collaboration-cta,
        .about-collaboration-cta:hover .manifesto-link-arrow,
        .about-collaboration-cta:focus-visible .manifesto-link-arrow {
          transform: none;
          transition: none;
        }
      }

      @container section-container (max-width: 720px) {
        .about-content {
          grid-template-columns: 1fr;
        }
        .about-portrait {
          margin-inline: auto;
        }
        .manifesto-pillars-grid {
          grid-template-columns: 1fr;
        }
        .about-collaboration {
          flex-direction: column;
          align-items: flex-start;
        }
        .about-collaboration-copy {
          flex: 0 0 auto;
          width: 100%;
        }
        .about-collaboration-modes {
          flex-direction: column;
          align-items: flex-start;
          gap: 0.35rem;
        }
        .about-collaboration-mode + .about-collaboration-mode::before {
          content: none;
        }
        .about-collaboration-cta {
          width: 100%;
        }
      }
    `,
  ],
})
export class AboutComponent {
  private readonly highlightService = inject(SectionHighlightService);
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly localeService = inject(LocaleService);
  private readonly profileService = inject(ProfileService);
  readonly copy = this.localeService.copy;
  profile = this.profileService.profile;
  readonly isLoading = computed(() => this.profileService.isLoading?.() ?? false);
  readonly error = computed(() => this.profileService.error?.() ?? null);
  readonly localeSwitchError = computed(() => this.profileService.localeSwitchError?.() ?? null);
  readonly asyncStateMode = computed<SectionAsyncStateMode>(() => {
    if (this.profile() === null && this.error()) return 'error';
    if (this.profile() === null && this.isLoading()) return 'loading';
    if (this.localeSwitchError()) return 'locale-error';
    return 'idle';
  });

  constructor() {
    if (this.profileService.requestFullProfile) {
      this.profileService.requestFullProfile();
    } else {
      void this.profileService.ensureFullProfileLoaded?.().catch(() => undefined);
    }
  }

  retryLoad(): void {
    void this.profileService.retryLoad?.();
  }

  readonly firstParagraph = computed(() => {
    const summary = this.profile()?.summary || '';
    return summary.split('\n\n')[0] || '';
  });

  readonly summaryParagraphs = computed(() => {
    const summary = this.profile()?.summary || '';
    const parts = summary.split('\n\n');
    return parts.slice(1).filter((p) => p.trim() !== '');
  });

  readonly aboutManifesto = computed<ProfileAboutManifesto | null>(() => {
    return this.profile()?.aboutManifesto ?? null;
  });

  readonly topSkills = computed<ProfileSkill[]>(() => {
    const profile = this.profile();
    if (!profile) return [];

    const rawSkills = profile.skills || [];
    const skillLookup = new Map(rawSkills.map((skill) => [skill.name.trim().toLowerCase(), skill]));

    const featured = (profile.featuredSkills || []).map((name) => name.trim()).filter(Boolean);

    if (featured.length > 0) {
      const seen = new Set<string>();
      const curated: ProfileSkill[] = [];
      for (const name of featured) {
        const key = name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const existing = skillLookup.get(key);
        curated.push(existing ? { ...existing, name } : { name, expert: true });
        if (curated.length === 6) break;
      }
      if (curated.length > 0) {
        return curated;
      }
    }

    const filtered = rawSkills.filter(
      (skill) => !GENERIC_SKILL_EXCLUSIONS.has(skill.name.trim().toLowerCase())
    );
    return (filtered.length > 0 ? filtered : rawSkills).slice(0, 6);
  });

  getInitials(fullName: string | undefined): string {
    if (!fullName) return '';
    return fullName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase();
  }

  getFirstParagraph(): string {
    return this.firstParagraph();
  }

  getSummaryParagraphs(): string[] {
    return this.summaryParagraphs();
  }

  selectSkill(skillName: string): void {
    this.highlightService.selectSkillAndNavigate(skillName);
  }

  formatSkillLabel(skillName: string): string {
    return formatSkillDisplayLabel(skillName, this.localeService.locale());
  }

  getTopSkills() {
    return this.topSkills();
  }

  getRomanNumeral(index: number): string {
    return ROMAN_NUMERALS[index] ?? String(index + 1);
  }

  getPillarLinkLabel(pillar: ProfileAboutManifestoPillar): string {
    const customLabel = pillar.ctaLabel?.trim();
    if (customLabel) return customLabel;
    const aboutCopy = this.copy().about;
    switch (pillar.targetSection) {
      case 'experience':
        return aboutCopy.pillarLinkFallbackExperience;
      case 'contact':
        return aboutCopy.pillarLinkFallbackContact;
      default:
        return aboutCopy.pillarLinkFallbackProjects;
    }
  }

  getPillarLinkAriaLabel(pillar: ProfileAboutManifestoPillar): string {
    return `${this.getPillarLinkLabel(pillar)} — ${pillar.title}`;
  }

  getCollaborationCtaAriaLabel(
    ctaLabel: string,
    targetSection: ProfileAboutManifestoTargetSection
  ): string {
    const sectionLabel = this.copy().sections[targetSection];
    return `${ctaLabel} (${this.copy().about.navigateToSectionAriaPrefix}${sectionLabel})`;
  }

  getPillarHref(pillar: ProfileAboutManifestoPillar): string {
    const subPath = this.normalizeSubPath(pillar.targetSubPath);
    return subPath ? `#${pillar.targetSection}/${subPath}` : `#${pillar.targetSection}`;
  }

  navigateToSection(
    event: Event,
    targetSection: ProfileAboutManifestoTargetSection,
    targetSubPath?: string
  ): void {
    event.preventDefault();
    const subPath = this.normalizeSubPath(targetSubPath);
    if (subPath) {
      this.keyboardNav.navigateToSectionById(targetSection, 'smooth', undefined, 'push', subPath);
      return;
    }
    this.keyboardNav.navigateToSectionById(targetSection);
  }

  private normalizeSubPath(subPath?: string | null): string | undefined {
    const normalized = subPath?.replace(/^[\s/]+/, '').trim();
    return normalized ? normalized : undefined;
  }
}
