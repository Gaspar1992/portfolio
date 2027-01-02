import { Component } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { WebMcpInspectorService } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductionCreditsComponent } from './production-credits.component';

@Component({
  imports: [ProductionCreditsComponent],
  template: `
    <footer>
      <app-production-credits></app-production-credits>
    </footer>
  `,
})
class TestClassicFooterHostComponent {}

@Component({
  imports: [ProductionCreditsComponent],
  template: `
    <div class="cinema-screen-viewport">
      <section class="cinema-slide cinema-the-end-slide" id="the-end">
        <div class="the-end-frame">
          <h2 class="the-end-title">THE END</h2>
          <app-production-credits class="the-end-production-credits"></app-production-credits>
        </div>
      </section>
    </div>
  `,
})
class TestCinemaEndSlideHostComponent {}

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
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)' ? matches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('ProductionCreditsComponent', () => {
  beforeEach(async () => {
    mockReducedMotion(false);
    await TestBed.configureTestingModule({
      imports: [TestClassicFooterHostComponent, TestCinemaEndSlideHostComponent],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should render production credits details and remain a safe no-op on toggle in Classic Mode footer', () => {
    const fixture = TestBed.createComponent(TestClassicFooterHostComponent);
    fixture.detectChanges();

    const details = fixture.nativeElement.querySelector(
      '[data-testid="production-credits"]'
    ) as HTMLDetailsElement;
    const repoLink = fixture.nativeElement.querySelector(
      '[data-testid="production-credits-repo-link"]'
    ) as HTMLAnchorElement;
    const llmsLink = fixture.nativeElement.querySelector(
      '[data-testid="production-credits-llms-link"]'
    ) as HTMLAnchorElement;

    expect(details).toBeTruthy();
    expect(repoLink?.getAttribute('href')).toBe('https://github.com/Gaspar1992/portfolio');
    expect(llmsLink?.getAttribute('href')).toBe('llms.txt');

    details.open = true;
    expect(() => details.dispatchEvent(new Event('toggle'))).not.toThrow();
  });

  it('should gate WebMCP trigger aria-controls until the deferred dialog is mounted', () => {
    const fixture = TestBed.createComponent(TestClassicFooterHostComponent);
    const inspector = TestBed.inject(WebMcpInspectorService);
    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector(
      '[data-testid="production-credits-webmcp-btn"]'
    ) as HTMLButtonElement;
    expect(trigger.getAttribute('aria-controls')).toBeNull();

    inspector.open();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-controls')).toBeNull();

    inspector.setDialogMounted(true);
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-controls')).toBe('webmcp-inspector-dialog');

    inspector.setDialogMounted(false);
    inspector.close(false);
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-controls')).toBeNull();
  });

  describe('Cinema Mode #the-end auto-scroll clamping', () => {
    let fixture: ComponentFixture<TestCinemaEndSlideHostComponent>;
    let viewport: HTMLElement;
    let details: HTMLDetailsElement;
    let scrollBySpy: ReturnType<typeof vi.fn>;

    function mockRects(rects: { viewport: DOMRect; title: DOMRect; details: DOMRect }): void {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement
      ): DOMRect {
        if (this.classList.contains('cinema-screen-viewport')) {
          return rects.viewport;
        }
        if (this.classList.contains('the-end-title')) {
          return rects.title;
        }
        if (this.classList.contains('production-credits')) {
          return rects.details;
        }
        return createRect(0, 0);
      });
    }

    beforeEach(() => {
      fixture = TestBed.createComponent(TestCinemaEndSlideHostComponent);
      fixture.detectChanges();

      viewport = fixture.nativeElement.querySelector('.cinema-screen-viewport') as HTMLElement;
      details = fixture.nativeElement.querySelector(
        '[data-testid="production-credits"]'
      ) as HTMLDetailsElement;
      scrollBySpy = vi.fn();
      viewport.scrollBy = scrollBySpy as unknown as typeof viewport.scrollBy;
    });

    it('should not scroll when expanded panel already fits inside .cinema-screen-viewport', () => {
      mockRects({
        viewport: createRect(100, 720),
        title: createRect(180, 230),
        details: createRect(500, 700),
      });

      details.open = true;
      details.dispatchEvent(new Event('toggle'));

      expect(scrollBySpy).not.toHaveBeenCalled();
    });

    it('should scroll smoothly by full bottom overflow when .the-end-title has ample top headroom', () => {
      mockReducedMotion(false);
      mockRects({
        viewport: createRect(100, 700),
        title: createRect(260, 310),
        details: createRect(540, 760),
      });

      details.open = true;
      details.dispatchEvent(new Event('toggle'));

      // desiredScroll = 760 - 700 + 16 = 76; maxScroll = 260 - 100 - 12 = 148
      expect(scrollBySpy).toHaveBeenCalledTimes(1);
      expect(scrollBySpy).toHaveBeenCalledWith({
        top: 76,
        behavior: 'smooth',
      });
    });

    it('should clamp scroll delta to available .the-end-title top headroom minus clearance', () => {
      mockReducedMotion(false);
      mockRects({
        viewport: createRect(100, 700),
        title: createRect(160, 210),
        details: createRect(520, 860),
      });

      details.open = true;
      details.dispatchEvent(new Event('toggle'));

      // desiredScroll = 860 - 700 + 16 = 176; maxScroll = 160 - 100 - 12 = 48
      expect(scrollBySpy).toHaveBeenCalledTimes(1);
      expect(scrollBySpy).toHaveBeenCalledWith({
        top: 48,
        behavior: 'smooth',
      });
    });

    it('should skip scrolling when .the-end-title has no remaining top headroom', () => {
      mockReducedMotion(false);
      mockRects({
        viewport: createRect(100, 700),
        title: createRect(108, 158),
        details: createRect(520, 860),
      });

      details.open = true;
      details.dispatchEvent(new Event('toggle'));

      // maxScroll = max(0, 108 - 100 - 12) = 0
      expect(scrollBySpy).not.toHaveBeenCalled();
    });

    it('should use auto scroll behavior when prefers-reduced-motion: reduce is active', () => {
      mockReducedMotion(true);
      mockRects({
        viewport: createRect(100, 700),
        title: createRect(220, 270),
        details: createRect(540, 750),
      });

      details.open = true;
      details.dispatchEvent(new Event('toggle'));

      expect(scrollBySpy).toHaveBeenCalledTimes(1);
      expect(scrollBySpy).toHaveBeenCalledWith({
        top: 66,
        behavior: 'auto',
      });
    });

    it('should not scroll when collapsing the details panel', () => {
      mockRects({
        viewport: createRect(100, 700),
        title: createRect(220, 270),
        details: createRect(540, 800),
      });

      details.open = false;
      details.dispatchEvent(new Event('toggle'));

      expect(scrollBySpy).not.toHaveBeenCalled();
    });
  });
});
