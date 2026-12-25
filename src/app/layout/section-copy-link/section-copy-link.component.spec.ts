import { type ComponentFixture, TestBed } from '@angular/core/testing';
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

  it('should copy full URL with section hash and announce confirmation', async () => {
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
    expect(component.copied()).toBe(true);
    expect(component.statusMessage()).toBe('Link to Technical Repertoire copied to clipboard');

    vi.advanceTimersByTime(2000);
    expect(component.copied()).toBe(false);
    expect(component.statusMessage()).toBe('');
  });

  it('should announce error message when clipboard write fails', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    await component.copySectionLink();
    fixture.detectChanges();

    expect(component.copied()).toBe(false);
    expect(component.statusMessage()).toBe('Unable to copy link to Technical Repertoire');
  });
});
