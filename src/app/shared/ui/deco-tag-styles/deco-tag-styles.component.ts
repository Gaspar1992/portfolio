import { Component, ViewEncapsulation } from '@angular/core';

/**
 * Shared deferred style host for `.tag-deco` utilities used exclusively by
 * lazy-loaded sections (`AboutComponent`, `ExperienceComponent`, `ProjectsComponent`).
 * Keeps `.tag-deco` out of the initial global stylesheet without duplicating CSS
 * across multiple component style budgets, while preserving `@layer base` cascade
 * precedence for Film Noir, reduced-motion, and print overrides.
 */
@Component({
  selector: 'app-deco-tag-styles',
  template: '',
  encapsulation: ViewEncapsulation.None,
  host: {
    hidden: '',
    'aria-hidden': 'true',
  },
  styles: [
    `
      @layer base {
        .tag-deco {
          display: inline-block;
          font-family: var(--font-display);
          font-size: 0.75rem;
          letter-spacing: 0.1em;
          text-transform: uppercase;
          padding: 0.5rem 1.2rem;
          background: var(--surface-elevated);
          border: 1.5px solid var(--color-gold);
          color: var(--color-gold-dark);
          margin: 0.4rem;
          transition:
            background-color 0.25s ease,
            color 0.25s ease,
            transform 0.25s ease,
            box-shadow 0.25s ease;
          font-weight: 600;
          position: relative;
          box-shadow: var(--shadow-sm);

          /* Ticket punch-out effect */
          mask-image:
            radial-gradient(circle at 0 50%, transparent 6px, black 6px),
            radial-gradient(circle at 100% 50%, transparent 6px, black 6px);

          &:hover {
            background: var(--accent-gold-fill);
            color: var(--ink-on-accent);
            transform: translateY(-2px);
            box-shadow: 0 4px 12px rgba(180, 140, 60, 0.3);
          }

          &.is-skill-match {
            background: var(--accent-gold-fill);
            color: var(--ink-on-accent);
            border-color: var(--accent-gold-strong);
          }

          &--toggle {
            cursor: pointer;
            background: var(--color-black);
            color: var(--color-gold-light);
            border-color: var(--color-gold);

            &:hover {
              background: var(--color-gold);
              color: var(--color-black);
            }

            @media (max-width: 1024px), (pointer: coarse) {
              display: inline-flex;
              align-items: center;
              justify-content: center;
              min-width: var(--touch-target-min, 44px);
              min-height: var(--touch-target-min, 44px);
            }
          }
        }
      }
    `,
  ],
})
export class DecoTagStylesComponent {}
