import { Component, ViewEncapsulation } from '@angular/core';

/**
 * Deferred style host for `.skill-marquee` utilities owned exclusively by
 * `SkillsComponent`. Keeps `.skill-marquee` out of the initial global stylesheet
 * while preserving the 4 kB per-component style budget and `@layer base` cascade
 * order for Film Noir, reduced-motion, and print overrides.
 */
@Component({
  selector: 'app-skill-marquee-styles',
  template: '',
  encapsulation: ViewEncapsulation.None,
  host: {
    hidden: '',
    'aria-hidden': 'true',
  },
  styles: [
    `
      @use "../../../styles/mixins";

      @layer base {
        .skill-marquee {
          background: var(--color-white);
          border: 2px solid var(--color-gold);
          padding: 1.5rem;
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          overflow: hidden;
          @include mixins.wrappable-control;
          transition:
            transform 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275),
            box-shadow 0.35s ease;

          &::before {
            content: "";
            position: absolute;
            inset: 4px;
            border: 2px dotted color-mix(in srgb, var(--color-gold-light), transparent 50%);
            pointer-events: none;
          }

          &:hover {
            transform: scale(1.05);
            box-shadow: 0 15px 30px rgba(154, 123, 45, 0.15);
            background: var(--surface-elevated);

            &::before {
              @media (prefers-reduced-motion: no-preference) {
                animation: marqueeBlink 1s infinite;
                animation-play-state: var(--ambient-play-state, running);
              }
            }
          }

          @keyframes marqueeBlink {
            0%,
            100% {
              opacity: 0.5;
            }
            50% {
              opacity: 1;
            }
          }

          .skill-name {
            font-family: var(--font-display);
            font-weight: 700;
            font-size: 0.9rem;
            letter-spacing: 0.15em;
            color: var(--color-black-soft);
            z-index: 1;
            @include mixins.wrappable-control;
          }

          &.headliner {
            background: var(--color-black);
            border-width: 3px;
            box-shadow: 0 5px 15px rgba(0, 0, 0, 0.2);

            .skill-name {
              color: var(--color-gold);
              font-size: 1.1rem;
            }

            &::after {
              content: "PREMIERE";
              position: absolute;
              inset-block-end: 0.65rem;
              inset-inline-start: 50%;
              transform: translateX(-50%);
              padding-inline-start: 0.3em;
              font-family: var(--font-display);
              font-size: 0.625rem;
              letter-spacing: 0.3em;
              color: var(--color-gold-light);
              opacity: 0.95;
            }
          }
        }
      }
    `,
  ],
})
export class SkillMarqueeStylesComponent {}
