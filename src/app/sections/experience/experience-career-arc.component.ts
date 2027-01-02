import { Component, computed, input, output } from '@angular/core';
import type { CareerStage, UiCopy } from '@core';
import type { CareerArcModel, CareerStageFilter } from './experience-career-arc';

@Component({
  selector: 'app-experience-career-arc',
  template: `
    <nav
      class="film-reel career-arc-nav"
      [attr.aria-label]="copy().careerArcNavAriaLabel"
      data-testid="experience-career-arc">
      <div class="career-arc-top">
        <span class="career-arc-title" data-testid="career-arc-title">{{ titleText() }}</span>
        <div
          class="career-arc-filters"
          role="group"
          [attr.aria-label]="copy().stageFiltersAriaLabel">
          <button
            type="button"
            class="stage-filter-btn"
            [class.is-pressed]="activeStage() === 'all'"
            [attr.aria-pressed]="activeStage() === 'all'"
            (click)="stageSelect.emit('all')"
            data-testid="career-stage-filter-all">
            {{ copy().stageAllLabel }} ({{ arc().totalRoles }})
          </button>
          @for (segment of arc().segments; track segment.stage) {
            <button
              type="button"
              class="stage-filter-btn"
              [class.is-pressed]="activeStage() === segment.stage"
              [attr.aria-pressed]="activeStage() === segment.stage"
              (click)="stageSelect.emit(segment.stage)"
              [attr.data-testid]="'career-stage-filter-' + segment.stage">
              {{ getStageLabel(segment.stage) }} ({{ segment.count }})
            </button>
          }
        </div>
      </div>

      @if (arc().segments.length > 0) {
        <div
          class="career-arc-bar"
          role="group"
          [attr.aria-label]="copy().careerActsAriaLabel"
          data-testid="career-arc-bar">
          @for (segment of arc().segments; track segment.stage) {
            <button
              type="button"
              class="career-arc-segment"
              [class.is-active]="activeStage() === 'all' || activeStage() === segment.stage"
              [class.is-selected]="activeStage() === segment.stage"
              [style.flex-grow]="segment.months"
              [attr.aria-pressed]="activeStage() === segment.stage"
              [attr.data-testid]="'career-act-segment-' + segment.stage"
              (click)="stageSelect.emit(segment.stage)">
              <span class="segment-label">
                {{ copy().actPrefix }} {{ segment.actNumeral }} · {{ getStageLabel(segment.stage) }} · {{ segment.rangeLabel }} · {{ segment.yearsFormatted }} {{ copy().yearsShort }}
              </span>
            </button>
          }
        </div>
      }

      @if (arc().takes.length > 0) {
        <div
          class="career-arc-takes"
          role="group"
          [attr.aria-label]="copy().takeJumpAriaLabel"
          data-testid="career-arc-takes">
          @for (take of arc().takes; track take.id) {
            <button
              type="button"
              class="take-chip"
              [class.is-active]="activeTakeId() === take.id"
              [class.is-dimmed]="activeStage() !== 'all' && activeStage() !== take.stage"
              [attr.data-testid]="'career-take-chip-' + take.id"
              (click)="takeSelect.emit(take.id)">
              {{ copy().takeShortPrefix }}{{ take.takeNumber }} {{ take.shortCompany }}
            </button>
          }
        </div>
      }

      <p
        class="sr-only"
        aria-live="polite"
        aria-atomic="true"
        data-testid="career-arc-status">
        {{ statusAnnouncement() }}
      </p>
    </nav>
  `,
  styles: [
    `
      .career-arc-nav {
        display: grid;
        gap: 0.5rem;
        padding: 0.65rem 0.9rem;
        background: #12100d;
        border: 2px solid var(--color-gold-dark);
        border-block-end: 1px solid var(--color-black);
        margin-block-end: -1px;
        color: #e7d29e;
      }

      .career-arc-top {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.45rem 0.75rem;
      }

      .career-arc-title {
        font: 600 0.64rem / 1.25 var(--font-display);
        letter-spacing: 0.16em;
        color: #dfc17b;
        text-transform: uppercase;
        white-space: nowrap;
      }

      .career-arc-filters,
      .career-arc-takes {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.35rem;
      }

      .stage-filter-btn {
        padding: 0.24rem 0.5rem;
        border: 1px solid #a88d50;
        background: transparent;
        color: #e7d29e;
        font: 600 0.62rem / 1.2 var(--font-display);
        letter-spacing: 0.12em;
        text-transform: uppercase;
        cursor: pointer;
        transition: background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease;

        &:hover {
          border-color: #e7d29e;
          color: #fff8f0;
          background: #2b2316;
        }

        &.is-pressed {
          background: #c9a962;
          color: #0d0d0d;
          border-color: #e7d29e;
          font-weight: 700;

          &:hover {
            background: #dfc17b;
            color: #0d0d0d;
          }
        }
      }

      .career-arc-bar {
        display: flex;
        align-items: stretch;
        gap: 2px;
        width: 100%;
        background: #12100d;
      }

      .career-arc-segment {
        min-width: 0;
        flex-basis: 0;
        padding: 0.34rem 0.55rem;
        text-align: left;
        border: 1px solid #9b844c;
        background: #171410;
        color: #d6c39a;
        font: 500 0.62rem / 1.3 var(--font-display);
        letter-spacing: 0.08em;
        text-transform: uppercase;
        cursor: pointer;
        transition: background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease;

        &.is-active {
          border-color: #b89c5d;
          background: #2a2216;
          color: #f5e6d3;
        }

        &.is-selected {
          border-color: #e7d29e;
          background: #3a2e1a;
          color: #fff8f0;
          box-shadow: inset 0 -2px 0 #dfc17b;
        }

        &:hover {
          border-color: #e7d29e;
          background: #332818;
          color: #fff8f0;
        }
      }

      .segment-label {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .take-chip {
        padding: 0.22rem 0.5rem;
        border: 1px solid #9b844c;
        background: #1c1812;
        color: #e2cb96;
        font: 500 0.66rem / 1.25 var(--font-body);
        letter-spacing: 0.04em;
        cursor: pointer;
        transition: background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease;

        &.is-dimmed {
          border-color: #857143;
          background: #12100d;
          color: #b5a179;
        }

        &.is-active {
          border-color: #e7d29e;
          background: #332818;
          color: #fff8f0;
        }

        &:hover {
          border-color: #e7d29e;
          background: #2b2316;
          color: #fff8f0;
        }
      }

      button:focus-visible {
        outline: 2px solid #e7d29e;
        outline-offset: 2px;
        position: relative;
        z-index: 1;
      }

      @container section-container (max-width: 720px) {
        .career-arc-nav {
          padding: 0.55rem 0.65rem;
        }

        .career-arc-title {
          font-size: 0.58rem;
          letter-spacing: 0.12em;
        }

        .career-arc-bar {
          flex-direction: column;
        }

        .career-arc-segment {
          flex-basis: auto;
        }

        .segment-label {
          white-space: normal;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        button {
          transition: none;
        }
      }
    `,
  ],
})
export class ExperienceCareerArcComponent {
  readonly arc = input.required<CareerArcModel>();
  readonly activeStage = input<CareerStageFilter>('all');
  readonly activeTakeId = input<string | null>(null);
  readonly statusAnnouncement = input<string>('');
  readonly copy = input.required<UiCopy['experience']>();

  readonly stageSelect = output<CareerStageFilter>();
  readonly takeSelect = output<string>();

  readonly titleText = computed(() => {
    const base = this.copy().careerArcTitle;
    const range = this.arc().rangeLabel;
    return range ? `${base} · ${range}` : base;
  });

  getStageLabel(stage: CareerStage): string {
    const labels = this.copy();
    switch (stage) {
      case 'architecture':
        return labels.stageArchitectureLabel;
      case 'engineering':
        return labels.stageEngineeringLabel;
      case 'foundations':
        return labels.stageFoundationsLabel;
    }
  }
}
