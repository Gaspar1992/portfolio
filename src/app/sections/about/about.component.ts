import { Component, computed, inject } from '@angular/core';
import { LocaleService, ProfileService, type ProfileSkill } from '@core';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import { formatSkillDisplayLabel } from '@core/utils/profile-curation.mjs';
import { SectionCopyLinkComponent } from '@layout/section-copy-link/section-copy-link.component';
import { SectionAsyncStateComponent } from '@shared/ui/section-async-state/section-async-state.component';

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

          @if (profile() === null && error()) {
            <app-section-async-state
              mode="error"
              [sectionTitle]="copy().about.title"
              [retrying]="isLoading()"
              variant="compact"
              (retry)="retryLoad()"
            />
          } @else if (profile() === null && isLoading()) {
            <app-section-async-state
              mode="loading"
              [sectionTitle]="copy().about.title"
              variant="compact"
            />
          } @else {
            @if (localeSwitchError()) {
              <app-section-async-state
                mode="locale-error"
                [sectionTitle]="copy().about.title"
                [retrying]="isLoading()"
                (retry)="retryLoad()"
              />
            }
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
                <p>{{ paragraph }}</p>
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

      @media (prefers-reduced-motion: reduce) {
        .about-skill-btn,
        .about-skill-btn:hover,
        .about-skill-arrow,
        .about-skill-btn:hover .about-skill-arrow,
        .about-skill-btn:focus-visible .about-skill-arrow {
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
      }
    `,
  ],
})
export class AboutComponent {
  private readonly highlightService = inject(SectionHighlightService);
  private readonly localeService = inject(LocaleService);
  private readonly profileService = inject(ProfileService);
  readonly copy = this.localeService.copy;
  profile = this.profileService.profile;
  readonly isLoading = computed(() => this.profileService.isLoading?.() ?? false);
  readonly error = computed(() => this.profileService.error?.() ?? null);
  readonly localeSwitchError = computed(() => this.profileService.localeSwitchError?.() ?? null);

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
}
