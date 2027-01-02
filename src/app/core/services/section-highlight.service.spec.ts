import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeyboardNavigationService } from './keyboard-navigation.service';
import { SectionHighlightService } from './section-highlight.service';
import { ViewModeService } from './view-mode.service';

describe('SectionHighlightService', () => {
  let service: SectionHighlightService;
  let viewModeService: ViewModeService;
  let mockKeyboardNav: { navigateToSectionById: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    if (typeof window.localStorage?.removeItem === 'function') {
      window.localStorage.removeItem('portfolio_effects_paused');
    }
    mockKeyboardNav = {
      navigateToSectionById: vi.fn().mockReturnValue(true),
    };

    TestBed.configureTestingModule({
      providers: [{ provide: KeyboardNavigationService, useValue: mockKeyboardNav }],
    });

    viewModeService = TestBed.inject(ViewModeService);
    viewModeService.effectsPaused.set(false);
    service = TestBed.inject(SectionHighlightService);
  });

  afterEach(() => {
    if (typeof window.localStorage?.removeItem === 'function') {
      window.localStorage.removeItem('portfolio_effects_paused');
    }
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
    expect(mockKeyboardNav.navigateToSectionById).toHaveBeenCalledTimes(1);
    expect(mockKeyboardNav.navigateToSectionById).toHaveBeenCalledWith(
      'experience',
      expect.any(String),
      ['experience-item-exp-1'],
      'push',
      undefined,
      { focusTarget: false }
    );
    expect(targetEl.scrollIntoView).not.toHaveBeenCalled();
    expect(targetEl.getAttribute('tabindex')).toBe('-1');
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
      expect.any(String),
      ['project-panel-proj-004', 'project-item-proj-004'],
      'push',
      undefined,
      { focusTarget: false }
    );
  });

  it('should defer highlight expiry until async target mounts via MutationObserver and notify KeyboardNavigationService', () => {
    vi.useFakeTimers();

    const observerCallbacks: MutationCallback[] = [];
    const disconnectSpy = vi.fn();
    class TrackingMutationObserver {
      observe = vi.fn();
      disconnect = disconnectSpy;
      takeRecords = vi.fn(() => []);
      constructor(cb: MutationCallback) {
        observerCallbacks.push(cb);
      }
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    service.highlightAndNavigate({
      section: 'projects',
      itemIds: ['proj-005'],
      focusItemId: 'proj-005',
      skillName: 'Angular',
    });

    // Initial coordinated navigation passes candidate IDs
    expect(mockKeyboardNav.navigateToSectionById).toHaveBeenCalledTimes(1);
    expect(mockKeyboardNav.navigateToSectionById).toHaveBeenCalledWith(
      'projects',
      'smooth',
      ['project-panel-proj-005', 'project-item-proj-005'],
      'push',
      undefined,
      { focusTarget: false }
    );
    expect(observerCallbacks.length).toBe(1);

    // Advance 1000ms before target mounts -> highlight must still be active
    vi.advanceTimersByTime(1000);
    expect(service.highlightedProjectIds().has('proj-005')).toBe(true);

    // Mount target card asynchronously
    const targetEl = document.createElement('article');
    targetEl.id = 'project-panel-proj-005';
    targetEl.scrollIntoView = vi.fn();
    targetEl.focus = vi.fn();
    document.body.appendChild(targetEl);

    observerCallbacks[0]([], {} as MutationObserver);

    expect(disconnectSpy).toHaveBeenCalledTimes(1);
    expect(mockKeyboardNav.navigateToSectionById).toHaveBeenCalledTimes(2);
    expect(mockKeyboardNav.navigateToSectionById).toHaveBeenLastCalledWith(
      'projects',
      'smooth',
      targetEl,
      'push',
      undefined,
      { focusTarget: false }
    );
    expect(targetEl.scrollIntoView).not.toHaveBeenCalled();
    expect(targetEl.getAttribute('tabindex')).toBe('-1');
    expect(targetEl.focus).toHaveBeenCalledWith({ preventScroll: true });

    // 3199ms after target mounted -> highlight is still active (full 3200ms window from mount)
    vi.advanceTimersByTime(3199);
    expect(service.highlightedProjectIds().has('proj-005')).toBe(true);

    // At 3200ms after target mounted -> highlight clears
    vi.advanceTimersByTime(1);
    expect(service.highlightedProjectIds().size).toBe(0);
    expect(service.activeSkillName()).toBeNull();
  });

  it('should clear highlights via fallback timer if async target never mounts before observer timeout', () => {
    vi.useFakeTimers();

    const disconnectSpy = vi.fn();
    class TrackingMutationObserver {
      observe = vi.fn();
      disconnect = disconnectSpy;
      takeRecords = vi.fn(() => []);
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    service.highlightAndNavigate({
      section: 'projects',
      itemIds: ['proj-missing'],
      focusItemId: 'proj-missing',
      skillName: 'Angular',
    });

    // Observer timeout (2000ms) disconnects observer and arms fallback 3200ms timer
    vi.advanceTimersByTime(2000);
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
    expect(service.highlightedProjectIds().has('proj-missing')).toBe(true);

    vi.advanceTimersByTime(3199);
    expect(service.highlightedProjectIds().has('proj-missing')).toBe(true);

    vi.advanceTimersByTime(1);
    expect(service.highlightedProjectIds().size).toBe(0);
    expect(service.activeSkillName()).toBeNull();
  });

  it('should record pendingSkillSelection and navigate to skills section with normalized slug', () => {
    service.selectSkillAndNavigate('  AI  ');

    expect(service.pendingSkillSelection()).toEqual({
      skillName: 'AI',
      requestId: 1,
    });
    expect(mockKeyboardNav.navigateToSectionById).toHaveBeenCalledWith(
      'skills',
      'smooth',
      undefined,
      'push',
      'ai'
    );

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
    expect(mockKeyboardNav.navigateToSectionById).toHaveBeenCalledWith(
      'skills',
      'instant',
      undefined,
      'push',
      'architectural-design'
    );
  });

  it('should forward optional subPath to KeyboardNavigationService when highlighting a project', () => {
    service.highlightAndNavigate({
      section: 'projects',
      itemIds: ['proj-005'],
      focusItemId: 'proj-005',
      subPath: 'angular-nx-platform',
    });

    expect(service.highlightedProjectIds().has('proj-005')).toBe(true);
    expect(mockKeyboardNav.navigateToSectionById).toHaveBeenCalledWith(
      'projects',
      expect.any(String),
      ['project-panel-proj-005', 'project-item-proj-005'],
      'push',
      'angular-nx-platform',
      { focusTarget: false }
    );
  });

  it('should use instant scroll when ViewModeService.effectsPaused is true', () => {
    viewModeService.effectsPaused.set(true);
    try {
      service.selectSkillAndNavigate('Angular');
      expect(mockKeyboardNav.navigateToSectionById).toHaveBeenCalledWith(
        'skills',
        'instant',
        undefined,
        'push',
        'angular'
      );
    } finally {
      viewModeService.effectsPaused.set(false);
    }
  });

  it('should highlight target certifications, navigate with cert-item selector, focus target, and clear after timeout', () => {
    vi.useFakeTimers();

    const targetEl = document.createElement('article');
    targetEl.id = 'cert-item-cert-001';
    targetEl.focus = vi.fn();
    document.body.appendChild(targetEl);

    service.highlightAndNavigate({
      section: 'projects',
      itemIds: ['proj-001'],
      skillName: 'Angular',
    });

    service.highlightAndNavigate({
      section: 'certifications',
      itemIds: ['cert-001', 'cert-002'],
      focusItemId: 'cert-001',
      skillName: 'Node.js',
    });

    expect(service.highlightedProjectIds().size).toBe(0);
    expect(service.highlightedExperienceIds().size).toBe(0);
    expect(service.highlightedCertificationIds().has('cert-001')).toBe(true);
    expect(service.highlightedCertificationIds().has('cert-002')).toBe(true);
    expect(service.activeSkillName()).toBe('Node.js');
    expect(mockKeyboardNav.navigateToSectionById).toHaveBeenLastCalledWith(
      'certifications',
      expect.any(String),
      ['cert-item-cert-001'],
      'push',
      undefined,
      { focusTarget: false }
    );
    expect(targetEl.getAttribute('tabindex')).toBe('-1');
    expect(targetEl.focus).toHaveBeenCalledWith({ preventScroll: true });

    vi.advanceTimersByTime(3200);
    expect(service.highlightedCertificationIds().size).toBe(0);
    expect(service.activeSkillName()).toBeNull();
  });
});
