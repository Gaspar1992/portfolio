import { Component, effect, inject, signal } from '@angular/core';
import {
  DateRangePipe,
  getAchievements,
  getFirstParagraph,
  normalizeSkillName,
  type ProfileExperience,
  ProfileService,
  SectionHighlightService,
  sortSkillsByPriority,
} from '@core';
import { SectionCopyLinkComponent } from '@layout';

const INITIAL_VISIBLE_SKILLS = 5;

@Component({
  selector: 'app-experience',
  imports: [DateRangePipe, SectionCopyLinkComponent],
  template: `
    <section 
      class="section-transition experience-section" 
      id="experience"
      aria-labelledby="experience-title"
      role="region"
      data-testid="experience-section">
      <div class="container">
        <div class="section-heading-row">
          <h2 class="text-center" id="experience-title">Motion Picture Credits</h2>
          <app-section-copy-link
            sectionId="experience"
            sectionLabel="Motion Picture Credits" />
        </div>
        
        <div class="divider-deco mb-6" aria-hidden="true">
          <div class="divider-icon">
            <span>★</span>
          </div>
        </div>

        <div class="film-reel" aria-hidden="true">
          <span class="reel-label reel-label--left">KODAK · SAFETY FILM · 5247</span>
          <span class="reel-label reel-label--right">★ PORTFOLIO ★ 35MM ★</span>
        </div>

        <ul class="film-strip timeline" role="list" aria-label="Work experience" data-testid="experience-timeline">
          @for (exp of profile()?.experience; track exp.id; let i = $index) {
            <li class="timeline-list-item">
              <article 
                class="reel-frame timeline-item" 
                [id]="'experience-item-' + exp.id"
                [class.is-highlighted]="isHighlighted(exp.id)"
                [attr.tabindex]="isHighlighted(exp.id) ? -1 : null"
                [attr.aria-label]="exp.title + ' at ' + exp.company" 
                data-testid="experience-item">
                <div class="frame-slate" aria-hidden="true">
                  <span class="slate-take">TAKE {{ formatFrameNumber(i + 1) }}</span>
                  <span class="slate-scene">SCENE {{ profile()?.experience?.length }}-{{ formatFrameNumber(i + 1) }}</span>
                </div>
                <div class="card-deco frame-card timeline-card">
                  <header class="timeline-header">
                    <h3 data-testid="experience-title">{{ exp.title }}</h3>
                    <span class="timeline-company" data-testid="experience-company">{{ exp.company }}</span>
                    <time class="timeline-date" [attr.datetime]="exp.startDate" data-testid="experience-date">
                      {{ exp.startDate | dateRange:exp.endDate:exp.isCurrent }}
                    </time>
                  </header>
                  
                  @if (getSummary(exp); as summary) {
                    <p class="timeline-description" data-testid="experience-summary">
                      {{ summary }}
                    </p>
                  }

                  @if (getHighlights(exp); as highlights) {
                    @if (highlights.length > 0) {
                      <ul class="timeline-achievements" role="list" aria-label="Key achievements">
                        @for (achievement of highlights; track achievement) {
                          <li>{{ achievement }}</li>
                        }
                      </ul>
                    }
                  }

                  @if (hasArchitecturalNotes(exp)) {
                    <div class="directors-cut" data-testid="experience-notes">
                      <button
                        type="button"
                        class="directors-cut-toggle"
                        [id]="'exp-notes-toggle-' + exp.id"
                        [attr.aria-expanded]="isNotesExpanded(exp.id)"
                        [attr.aria-controls]="'exp-notes-' + exp.id"
                        (click)="toggleNotes(exp.id)"
                        data-testid="experience-notes-toggle">
                        <span>Director's Cut · Architectural Notes</span>
                        <svg
                          class="directors-cut-chevron"
                          [class.expanded]="isNotesExpanded(exp.id)"
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          aria-hidden="true">
                          <path
                            fill-rule="evenodd"
                            clip-rule="evenodd"
                            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" />
                        </svg>
                      </button>
                      <div
                        class="directors-cut-panel"
                        [id]="'exp-notes-' + exp.id"
                        role="region"
                        [attr.aria-labelledby]="'exp-notes-toggle-' + exp.id"
                        [hidden]="!isNotesExpanded(exp.id)"
                        data-testid="experience-notes-panel">
                        @if (exp.scope) {
                          <p class="directors-cut-row" data-testid="experience-scope">
                            <span class="directors-cut-label">Scope:</span>
                            <span>{{ exp.scope }}</span>
                          </p>
                        }
                        @if (exp.impact) {
                          <p class="directors-cut-row" data-testid="experience-impact">
                            <span class="directors-cut-label">Impact:</span>
                            <span>{{ exp.impact }}</span>
                          </p>
                        }
                      </div>
                    </div>
                  }

                  @if (exp.skills.length > 0) {
                    <ul
                      class="timeline-tags"
                      [id]="'exp-skills-' + exp.id"
                      role="list"
                      aria-label="Technologies used">
                      @for (skill of getVisibleSkills(exp); track skill) {
                        <li class="tag-deco" [class.is-skill-match]="isMatchingSkill(exp.id, skill)">{{ skill }}</li>
                      }
                      @if (getHiddenSkillsCount(exp) > 0) {
                        <li class="tag-toggle-item">
                          <button
                            type="button"
                            class="tag-deco tag-deco--toggle"
                            [attr.aria-expanded]="isExpanded(exp.id)"
                            [attr.aria-controls]="'exp-skills-' + exp.id"
                            [attr.aria-label]="
                              isExpanded(exp.id)
                                ? 'Show less technologies for ' + exp.title
                                : 'Show ' +
                                  getHiddenSkillsCount(exp) +
                                  ' more technologies for ' +
                                  exp.title
                            "
                            (click)="toggleSkills(exp.id)"
                            data-testid="experience-skills-toggle">
                            {{
                              isExpanded(exp.id)
                                ? 'SHOW LESS'
                                : '+' + getHiddenSkillsCount(exp) + ' MORE'
                            }}
                          </button>
                        </li>
                      }
                    </ul>
                  }
                </div>
              </article>
            </li>
          }
        </ul>
      </div>
    </section>
  `,
  styles: [
    `
    .timeline-list-item {
      margin-block-end: 1.5rem;
      &:last-child { margin-block-end: 0; }
    }

    .reel-frame {
      position: relative;
      transition: transform var(--transition-normal), box-shadow var(--transition-normal);
      &:hover { transform: scale(1.01); }

      &.is-highlighted {
        outline: 3px solid var(--accent-gold);
        outline-offset: 4px;
        box-shadow: 0 0 0 6px color-mix(in srgb, var(--accent-gold), transparent 72%);
      }
    }

    .tag-deco.is-skill-match {
      background: var(--accent-gold-fill);
      color: var(--ink-on-accent);
      border-color: var(--accent-gold-strong);
    }

    @media (prefers-reduced-motion: no-preference) {
      @supports ((animation-timeline: view()) and (animation-range: entry)) {
        .reel-frame {
          animation: filmReveal linear both;
          animation-timeline: view();
          animation-range: entry 5% cover 25%;
        }
      }
    }

    @keyframes filmReveal {
      0% { opacity: 0; transform: translateY(24px) scale(0.96); }
      40% { opacity: 0.85; }
      100% { opacity: 1; transform: translateY(0) scale(1); }
    }

    .frame-slate {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.35rem 0.8rem;
      background: linear-gradient(135deg, var(--color-black) 50%, var(--color-cream) 50%) 0 0 / 0.6rem 0.6rem;
      border: 2px solid var(--color-gold);
      border-block-end: none;
      font: 0.7rem/1.2 var(--font-display);
      letter-spacing: 0.2em;
      color: var(--color-on-dark);
      text-shadow: 1px 1px 0 var(--color-black);
    }

    .slate-take, .slate-scene {
      background: rgba(13, 13, 13, 0.85);
      padding: 0.1rem 0.5rem;
      border: 1px solid var(--color-gold-light);
    }

    .frame-card {
      position: relative;
      border: 2px solid var(--color-gold);
      border-block-start: none;
      background: var(--color-cream);
      padding: 1.5rem;
      box-shadow: inset 0 0 0 4px var(--color-cream-dark), inset 0 0 0 5px var(--color-gold);

      &::before, &::after {
        content: '';
        position: absolute;
        inset: auto;
        inset-block-start: 50%;
        width: 0.7rem;
        height: 0.7rem;
        aspect-ratio: 1;
        background: var(--color-gold);
        border: 2px solid var(--color-black);
        transform: translateY(-50%) rotate(45deg);
      }

      &::before { inset-inline-start: -1.2rem; }
      &::after { inset-inline-end: -1.2rem; }
    }

    .timeline-header {
      margin-block-end: 1rem;
      padding-block-end: 0.75rem;
      border-block-end: 1px dashed var(--color-gold-dark);
      h3 { margin-block-end: 0.25rem; }
    }

    .timeline-company, .timeline-date {
      display: block;
      font-family: var(--font-display);
    }

    .timeline-company {
      font-size: 0.9rem;
      color: var(--color-gold-text);
      letter-spacing: 0.1em;
    }

    .timeline-date {
      font-size: 0.8rem;
      color: var(--color-bronze);
      margin-block-start: 0.25rem;
    }

    .timeline-achievements {
      list-style: none;
      margin-block: 1rem;
      padding: 0;

      li {
        position: relative;
        padding-inline-start: 1.5rem;
        margin-block-end: 0.5rem;
        font-size: 0.95rem;

        &::before {
          content: '▸';
          position: absolute;
          inset-inline-start: 0;
          color: var(--color-gold);
        }
      }
    }

    .timeline-tags {
      list-style: none;
      margin: 1rem 0 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
    }

    @container section-container (max-width: 720px) {
      .frame-card {
        padding: 1rem;
        &::before, &::after { display: none; }
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .reel-frame, .reel-frame:hover {
        transform: none;
        transition: none;
        animation: none;
        opacity: 1;
      }
    }
    `,
  ],
})
export class ExperienceComponent {
  private readonly highlightService = inject(SectionHighlightService);
  profile = inject(ProfileService).profile;

  readonly expandedExperiences = signal<ReadonlySet<string>>(new Set());
  readonly expandedNotes = signal<ReadonlySet<string>>(new Set());

  constructor() {
    effect(() => {
      const highlighted = this.highlightService.highlightedExperienceIds();
      const activeSkill = this.highlightService.activeSkillName();
      if (highlighted.size === 0 || !activeSkill) return;

      const normalizedTarget = normalizeSkillName(activeSkill);
      const experiences = this.profile()?.experience ?? [];
      const toExpand: string[] = [];

      for (const exp of experiences) {
        if (!highlighted.has(exp.id)) continue;
        const sorted = this.getSortedSkills(exp.skills);
        const matchIndex = sorted.findIndex((s) => normalizeSkillName(s) === normalizedTarget);
        if (matchIndex >= INITIAL_VISIBLE_SKILLS) {
          toExpand.push(exp.id);
        }
      }

      if (toExpand.length > 0) {
        this.expandedExperiences.update((current) => {
          const next = new Set(current);
          for (const id of toExpand) {
            next.add(id);
          }
          return next;
        });
      }
    });
  }

  isHighlighted(expId: string): boolean {
    return this.highlightService.highlightedExperienceIds().has(expId);
  }

  isMatchingSkill(expId: string, skill: string): boolean {
    const activeSkill = this.highlightService.activeSkillName();
    if (!activeSkill || !this.isHighlighted(expId)) return false;
    return normalizeSkillName(skill) === normalizeSkillName(activeSkill);
  }

  isExpanded(expId: string): boolean {
    return this.expandedExperiences().has(expId);
  }

  toggleSkills(expId: string): void {
    this.expandedExperiences.update((current) => {
      const next = new Set(current);
      if (next.has(expId)) {
        next.delete(expId);
      } else {
        next.add(expId);
      }
      return next;
    });
  }

  isNotesExpanded(expId: string): boolean {
    return this.expandedNotes().has(expId);
  }

  toggleNotes(expId: string): void {
    this.expandedNotes.update((current) => {
      const next = new Set(current);
      if (next.has(expId)) {
        next.delete(expId);
      } else {
        next.add(expId);
      }
      return next;
    });
  }

  hasArchitecturalNotes(exp: ProfileExperience): boolean {
    return Boolean(exp.scope?.trim() || exp.impact?.trim());
  }

  getSummary(exp: ProfileExperience): string {
    const curated = exp.summary?.trim();
    if (curated) return curated;
    return exp.description ? this.getFirstParagraph(exp.description) : '';
  }

  getHighlights(exp: ProfileExperience): string[] {
    if (Array.isArray(exp.highlights)) {
      return exp.highlights;
    }
    return exp.description ? this.getAchievements(exp.description) : [];
  }

  getSortedSkills(skills: readonly string[]): string[] {
    return sortSkillsByPriority(skills);
  }

  getVisibleSkills(exp: ProfileExperience): string[] {
    const sorted = this.getSortedSkills(exp.skills);
    return this.isExpanded(exp.id) ? sorted : sorted.slice(0, INITIAL_VISIBLE_SKILLS);
  }

  getHiddenSkillsCount(exp: ProfileExperience): number {
    return Math.max(0, exp.skills.length - INITIAL_VISIBLE_SKILLS);
  }

  getAchievements(description: string): string[] {
    return getAchievements(description);
  }

  getFirstParagraph(description: string): string {
    return getFirstParagraph(description);
  }

  formatFrameNumber(n: number): string {
    return n.toString().padStart(2, '0');
  }
}
