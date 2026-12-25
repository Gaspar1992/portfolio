import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeyboardNavigationService } from './keyboard-navigation.service';
import { SectionHighlightService } from './section-highlight.service';

describe('SectionHighlightService', () => {
  let service: SectionHighlightService;
  let mockKeyboardNav: { navigateToSectionById: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    mockKeyboardNav = {
      navigateToSectionById: vi.fn().mockReturnValue(true),
    };

    TestBed.configureTestingModule({
      providers: [{ provide: KeyboardNavigationService, useValue: mockKeyboardNav }],
    });

    service = TestBed.inject(SectionHighlightService);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should highlight target experience items, navigate, focus target, and clear after timeout', () => {
    vi.useFakeTimers();

    const targetEl = document.createElement('article');
    targetEl.id = 'experience-item-exp-1';
    targetEl.scrollIntoView = vi.fn();
    targetEl.focus = vi.fn();
    document.body.appendChild(targetEl);

    service.highlightAndNavigate({
      section: 'experience',
      itemIds: ['exp-1', 'exp-2'],
      focusItemId: 'exp-1',
      skillName: 'Angular',
    });

    expect(service.highlightedExperienceIds().has('exp-1')).toBe(true);
    expect(service.highlightedExperienceIds().has('exp-2')).toBe(true);
    expect(service.activeSkillName()).toBe('Angular');
    expect(mockKeyboardNav.navigateToSectionById).toHaveBeenCalledWith(
      'experience',
      expect.any(String)
    );
    expect(targetEl.scrollIntoView).toHaveBeenCalled();
    expect(targetEl.focus).toHaveBeenCalledWith({ preventScroll: true });

    vi.advanceTimersByTime(3200);
    expect(service.highlightedExperienceIds().size).toBe(0);
    expect(service.activeSkillName()).toBeNull();
  });

  it('should switch highlight to projects and clear experience highlights', () => {
    service.highlightAndNavigate({
      section: 'experience',
      itemIds: ['exp-1'],
      skillName: 'Angular',
    });

    service.highlightAndNavigate({
      section: 'projects',
      itemIds: ['proj-004'],
      focusItemId: 'proj-004',
      skillName: 'TypeScript',
    });

    expect(service.highlightedExperienceIds().size).toBe(0);
    expect(service.highlightedProjectIds().has('proj-004')).toBe(true);
    expect(service.activeSkillName()).toBe('TypeScript');
    expect(mockKeyboardNav.navigateToSectionById).toHaveBeenCalledWith(
      'projects',
      expect.any(String)
    );
  });

  it('should record pendingSkillSelection and navigate to skills section', () => {
    service.selectSkillAndNavigate('  AI  ');

    expect(service.pendingSkillSelection()).toEqual({
      skillName: 'AI',
      requestId: 1,
    });
    expect(mockKeyboardNav.navigateToSectionById).toHaveBeenCalledWith('skills', 'smooth');

    service.clearPendingSkillSelection();
    expect(service.pendingSkillSelection()).toBeNull();
  });

  it('should ignore empty skill names and respect prefers-reduced-motion', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
    } as MediaQueryList);

    service.selectSkillAndNavigate('   ');
    expect(service.pendingSkillSelection()).toBeNull();
    expect(mockKeyboardNav.navigateToSectionById).not.toHaveBeenCalled();

    service.selectSkillAndNavigate('Architectural Design');
    expect(service.pendingSkillSelection()?.skillName).toBe('Architectural Design');
    expect(mockKeyboardNav.navigateToSectionById).toHaveBeenCalledWith('skills', 'instant');
  });
});
