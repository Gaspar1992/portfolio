import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { LOCALE_STORAGE_KEY, LocaleService, RoleLensService } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SectionCopyLinkComponent } from './section-copy-link.component';

describe('SectionCopyLinkComponent', () => {
  let fixture: ComponentFixture<SectionCopyLinkComponent>;
  let component: SectionCopyLinkComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SectionCopyLinkComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SectionCopyLinkComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('sectionId', 'skills');
    fixture.componentRef.setInput('sectionLabel', 'Technical Repertoire');
    fixture.detectChanges();
  });

  afterEach(() => {
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
    window.history.replaceState({}, '', window.location.pathname);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should render an accessible copy link button and polite live region', () => {
    const button = fixture.nativeElement.querySelector(
      '[data-testid="section-copy-link"]'
    ) as HTMLButtonElement | null;
    const status = fixture.nativeElement.querySelector(
      '[data-testid="section-copy-link-status"]'
    ) as HTMLElement | null;

    expect(button).toBeTruthy();
    expect(button?.getAttribute('aria-label')).toBe('Copy link to Technical Repertoire');
    expect(button?.getAttribute('title')).toBe('Copy link to Technical Repertoire');
    expect(status?.getAttribute('aria-live')).toBe('polite');
  });

  it('should scope both button and status data-testid when custom buttonTestId is provided', () => {
    fixture.componentRef.setInput('buttonTestId', 'project-copy-link');
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector(
      '[data-testid="project-copy-link"]'
    ) as HTMLButtonElement | null;
    const status = fixture.nativeElement.querySelector(
      '[data-testid="project-copy-link-status"]'
    ) as HTMLElement | null;

    expect(button).toBeTruthy();
    expect(status).toBeTruthy();
    expect(
      fixture.nativeElement.querySelector('[data-testid="section-copy-link-status"]')
    ).toBeNull();
  });

  it('should copy full URL with section hash, show visible Copied badge, and auto-dismiss after 2000ms', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    await component.copySectionLink();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedUrl = writeText.mock.calls[0][0] as string;
    expect(copiedUrl).toMatch(/#skills$/);
    expect(component.copyState()).toBe('copied');
    expect(component.statusMessage()).toBe('Link to Technical Repertoire copied to clipboard');

    const button = fixture.nativeElement.querySelector(
      '[data-testid="section-copy-link"]'
    ) as HTMLButtonElement | null;
    expect(button?.getAttribute('title')).toBe('Link copied!');

    const badge = fixture.nativeElement.querySelector(
      '[data-testid="section-copy-link-feedback"]'
    ) as HTMLElement | null;
    expect(badge).toBeTruthy();
    expect(badge?.textContent?.trim()).toBe('Copied');
    expect(badge?.classList.contains('is-copied')).toBe(true);

    vi.advanceTimersByTime(1999);
    expect(component.copyState()).toBe('copied');

    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(component.copyState()).toBe('idle');
    expect(component.statusMessage()).toBe('');
    expect(
      fixture.nativeElement.querySelector('[data-testid="section-copy-link-feedback"]')
    ).toBeNull();
  });

  it('should show visible Copy failed badge in error styling and auto-dismiss after 4000ms when clipboard write fails', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    await component.copySectionLink();
    fixture.detectChanges();

    expect(component.copyState()).toBe('failed');
    expect(component.statusMessage()).toBe('Unable to copy link to Technical Repertoire');

    const badge = fixture.nativeElement.querySelector(
      '[data-testid="section-copy-link-feedback"]'
    ) as HTMLElement | null;
    expect(badge).toBeTruthy();
    expect(badge?.textContent?.trim()).toBe('Copy failed');
    expect(badge?.classList.contains('is-failed')).toBe(true);

    vi.advanceTimersByTime(3999);
    expect(component.copyState()).toBe('failed');

    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(component.copyState()).toBe('idle');
    expect(component.statusMessage()).toBe('');
  });

  it('should show Copy failed badge when clipboard API is unavailable and clear timers on destroy', async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });

    await component.copySectionLink();
    fixture.detectChanges();

    expect(component.copyState()).toBe('failed');
    expect(component.statusMessage()).toBe('Unable to copy link to Technical Repertoire');

    const badge = fixture.nativeElement.querySelector(
      '[data-testid="section-copy-link-feedback"]'
    ) as HTMLElement | null;
    expect(badge?.textContent?.trim()).toBe('Copy failed');

    fixture.destroy();
    expect(clearTimeoutSpy).toHaveBeenCalled();
  });

  it('should include ?lang=es#<sectionId> in copied URL when Spanish is active and preserve existing query params', async () => {
    window.history.replaceState({}, '', `${window.location.pathname}?ref=recruiter`);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const localeService = TestBed.inject(LocaleService);
    localeService.locale.set('es');
    fixture.componentRef.setInput('sectionId', 'about');
    fixture.componentRef.setInput('sectionLabel', 'Sobre Mí');
    fixture.detectChanges();

    await component.copySectionLink();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedUrl = new URL(writeText.mock.calls[0][0] as string);
    expect(copiedUrl.searchParams.get('lang')).toBe('es');
    expect(copiedUrl.searchParams.get('ref')).toBe('recruiter');
    expect(copiedUrl.hash).toBe('#about');
  });

  it('should serialize hashParams into the fragment while preserving lang=es and search params', async () => {
    window.history.replaceState({}, '', `${window.location.pathname}?ref=techlead`);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const localeService = TestBed.inject(LocaleService);
    localeService.locale.set('es');
    fixture.componentRef.setInput('sectionId', 'projects/ai-systems-mcps');
    fixture.componentRef.setInput('hashParams', {
      layer: 'ai-layer-1',
      adr: 'ADR-01',
      node: '0',
      ignored: null,
    });
    fixture.componentRef.setInput('sectionLabel', 'AI Systems & MCPs · ADR-01');
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector(
      '[data-testid="section-copy-link"]'
    ) as HTMLButtonElement | null;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(button?.getAttribute('title')).toBe('Copiar enlace a AI Systems & MCPs · ADR-01');
      expect(button?.getAttribute('aria-label')).toBe('Copiar enlace a AI Systems & MCPs · ADR-01');
    });

    await component.copySectionLink();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedUrl = new URL(writeText.mock.calls[0][0] as string);
    expect(copiedUrl.searchParams.get('lang')).toBe('es');
    expect(copiedUrl.searchParams.get('ref')).toBe('techlead');
    expect(copiedUrl.hash).toBe('#projects/ai-systems-mcps?layer=ai-layer-1&adr=ADR-01&node=0');
  });

  it('should include active ?focus= alongside ?lang=es in copied section links', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const localeService = TestBed.inject(LocaleService);
    const roleLensService = TestBed.inject(RoleLensService);
    localeService.locale.set('es');
    roleLensService.setRoleFocus('ai-mcp-systems');
    fixture.detectChanges();

    await component.copySectionLink();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedUrl = new URL(writeText.mock.calls[0][0] as string);
    expect(copiedUrl.searchParams.get('lang')).toBe('es');
    expect(copiedUrl.searchParams.get('focus')).toBe('ai-mcp-systems');
    expect(copiedUrl.hash).toBe('#skills');
  });
});
