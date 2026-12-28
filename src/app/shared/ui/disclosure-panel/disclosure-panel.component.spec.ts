import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DisclosurePanelComponent } from './disclosure-panel.component';

@Component({
  imports: [DisclosurePanelComponent],
  template: `
    <app-disclosure-panel
      label="Archive Section"
      toggleId="sample-toggle"
      panelId="sample-panel"
      containerTestId="sample-disclosure"
      toggleTestId="sample-toggle"
      panelTestId="sample-panel"
      [(expanded)]="expanded"
    >
      <p data-testid="projected-content">Archived details</p>
    </app-disclosure-panel>
  `,
})
class TestDisclosureHostComponent {
  readonly expanded = signal(false);
}

@Component({
  imports: [DisclosurePanelComponent],
  template: `
    <div class="cinema-screen-viewport" style="scroll-padding-top: 24px;">
      <app-disclosure-panel
        label="Archive Section"
        toggleId="cinema-toggle"
        panelId="cinema-panel"
        containerTestId="cinema-disclosure"
        toggleTestId="cinema-toggle"
        panelTestId="cinema-panel"
        [(expanded)]="expanded"
      >
        <p data-testid="cinema-projected-content">Archived credentials</p>
      </app-disclosure-panel>
    </div>
  `,
})
class TestCinemaDisclosureHostComponent {
  readonly expanded = signal(false);
}

function createRect(top: number, bottom: number): DOMRect {
  return {
    x: 0,
    y: top,
    top,
    bottom,
    left: 0,
    right: 800,
    width: 800,
    height: bottom - top,
    toJSON: () => ({}),
  } as DOMRect;
}

function mockReducedMotion(matches: boolean): void {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query === '(prefers-reduced-motion: reduce)' ? matches : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as unknown as MediaQueryList
  );
}

describe('DisclosurePanelComponent', () => {
  let fixture: ComponentFixture<TestDisclosureHostComponent>;
  let host: TestDisclosureHostComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestDisclosureHostComponent, TestCinemaDisclosureHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TestDisclosureHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should render a button toggle with ARIA attributes, 20px SVG chevron, and lazy @if panel mounting', () => {
    const toggle = fixture.nativeElement.querySelector(
      '[data-testid="sample-toggle"]'
    ) as HTMLButtonElement;
    const chevron = toggle.querySelector('svg.disclosure-chevron') as SVGSVGElement;

    expect(toggle.tagName).toBe('BUTTON');
    expect(toggle.getAttribute('type')).toBe('button');
    expect(toggle.getAttribute('id')).toBe('sample-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBeNull();
    expect(chevron).toBeTruthy();
    expect(chevron.getAttribute('width')).toBe('20');
    expect(chevron.getAttribute('height')).toBe('20');
    expect(chevron.classList.contains('expanded')).toBe(false);

    // Panel and projected content stay unmounted when collapsed
    expect(fixture.nativeElement.querySelector('[data-testid="sample-panel"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="projected-content"]')).toBeNull();

    // Clicking expands and mounts the region panel
    toggle.click();
    fixture.detectChanges();

    expect(host.expanded()).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('aria-controls')).toBe('sample-panel');
    expect(chevron.classList.contains('expanded')).toBe(true);

    const panel = fixture.nativeElement.querySelector(
      '[data-testid="sample-panel"]'
    ) as HTMLElement;
    expect(panel).toBeTruthy();
    expect(panel.getAttribute('id')).toBe('sample-panel');
    expect(panel.getAttribute('role')).toBe('region');
    expect(panel.getAttribute('aria-labelledby')).toBe('sample-toggle');
    expect(
      fixture.nativeElement.querySelector('[data-testid="projected-content"]')?.textContent
    ).toContain('Archived details');

    // Clicking again collapses and unmounts the region panel
    toggle.click();
    fixture.detectChanges();

    expect(host.expanded()).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBeNull();
    expect(chevron.classList.contains('expanded')).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="sample-panel"]')).toBeNull();
  });

  describe('Cinema viewport auto-scroll', () => {
    let cinemaFixture: ComponentFixture<TestCinemaDisclosureHostComponent>;
    let cinemaHost: TestCinemaDisclosureHostComponent;
    let viewport: HTMLElement;
    let toggle: HTMLButtonElement;
    let scrollBySpy: ReturnType<typeof vi.fn>;

    function mockElementRects(rects: {
      viewport: DOMRect;
      panel: DOMRect;
      content: DOMRect;
    }): void {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement
      ): DOMRect {
        if (this.classList.contains('cinema-screen-viewport')) {
          return rects.viewport;
        }
        if (this.classList.contains('disclosure-panel')) {
          return rects.panel;
        }
        if (this.classList.contains('disclosure-content')) {
          return rects.content;
        }
        return createRect(0, 0);
      });
    }

    beforeEach(() => {
      cinemaFixture = TestBed.createComponent(TestCinemaDisclosureHostComponent);
      cinemaHost = cinemaFixture.componentInstance;
      cinemaFixture.detectChanges();

      viewport = cinemaFixture.nativeElement.querySelector(
        '.cinema-screen-viewport'
      ) as HTMLElement;
      toggle = cinemaFixture.nativeElement.querySelector(
        '[data-testid="cinema-toggle"]'
      ) as HTMLButtonElement;
      scrollBySpy = vi.fn();
      viewport.scrollBy = scrollBySpy as unknown as typeof viewport.scrollBy;
    });

    it('should smoothly scroll below-fold expanded content into .cinema-screen-viewport', () => {
      mockReducedMotion(false);
      mockElementRects({
        viewport: createRect(100, 700),
        panel: createRect(580, 780),
        content: createRect(624, 780),
      });

      toggle.click();
      cinemaFixture.detectChanges();

      expect(scrollBySpy).toHaveBeenCalledTimes(1);
      expect(scrollBySpy).toHaveBeenCalledWith({
        top: 96,
        behavior: 'smooth',
      });
    });

    it('should clamp scroll delta for tall panels so toggle remains below scroll-padding-top', () => {
      mockReducedMotion(false);
      mockElementRects({
        viewport: createRect(100, 700),
        panel: createRect(600, 1400),
        content: createRect(644, 1400),
      });

      toggle.click();
      cinemaFixture.detectChanges();

      // Max allowed scroll: panelTop (600) - (viewportTop (100) + scrollPaddingTop (24)) = 476
      expect(scrollBySpy).toHaveBeenCalledTimes(1);
      expect(scrollBySpy).toHaveBeenCalledWith({
        top: 476,
        behavior: 'smooth',
      });
    });

    it('should use auto scroll behavior when prefers-reduced-motion: reduce is active', () => {
      mockReducedMotion(true);
      mockElementRects({
        viewport: createRect(100, 700),
        panel: createRect(580, 780),
        content: createRect(624, 780),
      });

      toggle.click();
      cinemaFixture.detectChanges();

      expect(scrollBySpy).toHaveBeenCalledTimes(1);
      expect(scrollBySpy).toHaveBeenCalledWith({
        top: 96,
        behavior: 'auto',
      });
    });

    it('should not scroll when collapsing an expanded panel or on programmatic expansion', () => {
      mockReducedMotion(false);
      mockElementRects({
        viewport: createRect(100, 700),
        panel: createRect(580, 780),
        content: createRect(624, 780),
      });

      // Programmatic expansion should not trigger toggle scroll
      cinemaHost.expanded.set(true);
      cinemaFixture.detectChanges();
      expect(scrollBySpy).not.toHaveBeenCalled();

      // User collapse should not trigger scroll
      toggle.click();
      cinemaFixture.detectChanges();
      expect(cinemaHost.expanded()).toBe(false);
      expect(scrollBySpy).not.toHaveBeenCalled();
    });

    it('should not scroll when expanded content already fits inside .cinema-screen-viewport', () => {
      mockReducedMotion(false);
      mockElementRects({
        viewport: createRect(100, 700),
        panel: createRect(200, 500),
        content: createRect(244, 500),
      });

      toggle.click();
      cinemaFixture.detectChanges();

      expect(scrollBySpy).not.toHaveBeenCalled();
    });
  });
});
