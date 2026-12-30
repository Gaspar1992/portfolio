import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { LOCALE_STORAGE_KEY, LocaleService } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleToggleGroupComponent } from './locale-toggle-group.component';

describe('LocaleToggleGroupComponent', () => {
  let fixture: ComponentFixture<LocaleToggleGroupComponent>;
  let localeService: LocaleService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LocaleToggleGroupComponent],
    }).compileComponents();

    localeService = TestBed.inject(LocaleService);
    localeService.setLocale('en');

    fixture = TestBed.createComponent(LocaleToggleGroupComponent);
    fixture.componentRef.setInput('selectedLocale', 'en');
    fixture.componentRef.setInput('groupAriaLabel', 'CV edition language');
    fixture.detectChanges();
  });

  afterEach(() => {
    localeService.setLocale('en');
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
  });

  it('renders an accessible group with sr-only full language names and conditional lang in EN locale', () => {
    const host = fixture.nativeElement as HTMLElement;
    const group = host.querySelector<HTMLElement>('[role="group"]');
    const buttons = Array.from(host.querySelectorAll<HTMLButtonElement>('button'));

    expect(group).toBeTruthy();
    expect(group?.getAttribute('aria-label')).toBe('CV edition language');
    expect(group?.classList.contains('cv-edition-group')).toBe(true);
    expect(buttons.length).toBe(2);

    const [enBtn, esBtn] = buttons;
    expect(enBtn.classList.contains('deco-segmented-btn')).toBe(true);
    expect(enBtn.classList.contains('cv-edition-btn')).toBe(true);
    expect(enBtn.classList.contains('is-active')).toBe(true);
    expect(enBtn.getAttribute('aria-pressed')).toBe('true');
    expect(enBtn.getAttribute('lang')).toBeNull();
    expect(enBtn.querySelector('.sr-only')?.textContent?.trim()).toBe('— English');

    expect(esBtn.classList.contains('deco-segmented-btn')).toBe(true);
    expect(esBtn.classList.contains('is-active')).toBe(false);
    expect(esBtn.getAttribute('aria-pressed')).toBe('false');
    expect(esBtn.getAttribute('lang')).toBe('es');
    expect(esBtn.querySelector('.sr-only')?.textContent?.trim()).toBe('— Español');
    expect(host.querySelector('.lang-sep')).toBeNull();
  });

  it('flips conditional lang attributes when page locale switches to ES independently of selectedLocale', () => {
    fixture.componentRef.setInput('selectedLocale', 'en');
    localeService.setLocale('es');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const [enBtn, esBtn] = Array.from(host.querySelectorAll<HTMLButtonElement>('button'));

    expect(enBtn.getAttribute('aria-pressed')).toBe('true');
    expect(enBtn.getAttribute('lang')).toBe('en');
    expect(esBtn.getAttribute('aria-pressed')).toBe('false');
    expect(esBtn.getAttribute('lang')).toBeNull();
  });

  it('supports nav and drawer variants with separator, titles, test IDs, and emits localeSelect', () => {
    const spy = vi.fn();
    fixture.componentInstance.localeSelect.subscribe(spy);

    fixture.componentRef.setInput('variant', 'nav');
    fixture.componentRef.setInput('showSeparator', true);
    fixture.componentRef.setInput('enTitle', 'Switch language to English');
    fixture.componentRef.setInput('esTitle', 'Cambiar idioma a español');
    fixture.componentRef.setInput('groupTestId', 'lang-switcher');
    fixture.componentRef.setInput('enTestId', 'lang-switch-en');
    fixture.componentRef.setInput('esTestId', 'lang-switch-es');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const group = host.querySelector<HTMLElement>('[data-testid="lang-switcher"]');
    expect(group?.classList.contains('nav-lang-switcher')).toBe(true);
    expect(host.querySelector('.lang-sep')?.getAttribute('aria-hidden')).toBe('true');

    const enBtn = host.querySelector<HTMLButtonElement>('[data-testid="lang-switch-en"]');
    const esBtn = host.querySelector<HTMLButtonElement>('[data-testid="lang-switch-es"]');
    expect(enBtn?.getAttribute('title')).toBe('Switch language to English');
    expect(esBtn?.getAttribute('title')).toBe('Cambiar idioma a español');

    esBtn?.click();
    enBtn?.click();
    expect(spy).toHaveBeenNthCalledWith(1, 'es');
    expect(spy).toHaveBeenNthCalledWith(2, 'en');

    fixture.componentRef.setInput('variant', 'drawer');
    fixture.detectChanges();
    expect(group?.classList.contains('lang-switcher--drawer')).toBe(true);
  });
});
