import { DOCUMENT, Injectable, inject } from '@angular/core';

interface SavedScrollStyles {
  overflowY: string;
  overscrollBehavior: string;
}

const SCROLL_LOCK_CLASS = 'modal-scroll-locked';
const SCROLL_CONTAINER_SELECTORS = ['.cinema-screen-viewport', '.snap-container'] as const;

@Injectable({
  providedIn: 'root',
})
export class ModalScrollLockService {
  private readonly document = inject(DOCUMENT);
  private readonly activeOwners = new Set<object>();
  private readonly savedStyles = new Map<HTMLElement, SavedScrollStyles>();

  acquire(owner: object): void {
    if (this.activeOwners.has(owner)) {
      return;
    }

    const shouldLock = this.activeOwners.size === 0;
    this.activeOwners.add(owner);

    if (shouldLock) {
      this.applyLock();
    }
  }

  release(owner: object): void {
    if (!this.activeOwners.delete(owner)) {
      return;
    }

    if (this.activeOwners.size === 0) {
      this.removeLock();
    }
  }

  isLocked(): boolean {
    return this.activeOwners.size > 0;
  }

  private applyLock(): void {
    const targets = this.getLockTargets();
    for (const element of targets) {
      if (!this.savedStyles.has(element)) {
        this.savedStyles.set(element, {
          overflowY: element.style.overflowY,
          overscrollBehavior: element.style.overscrollBehavior,
        });
      }
      element.classList.add(SCROLL_LOCK_CLASS);
      element.style.overflowY = 'hidden';
      element.style.overscrollBehavior = 'none';
    }
  }

  private removeLock(): void {
    for (const [element, styles] of this.savedStyles.entries()) {
      element.classList.remove(SCROLL_LOCK_CLASS);
      element.style.overflowY = styles.overflowY;
      element.style.overscrollBehavior = styles.overscrollBehavior;
    }
    this.savedStyles.clear();
  }

  private getLockTargets(): HTMLElement[] {
    const targets = new Set<HTMLElement>();

    for (const selector of SCROLL_CONTAINER_SELECTORS) {
      const elements = this.document.querySelectorAll<HTMLElement>(selector);
      for (const element of elements) {
        targets.add(element);
      }
    }

    if (this.document.documentElement) {
      targets.add(this.document.documentElement);
    }

    return Array.from(targets);
  }
}
