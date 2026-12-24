import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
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

describe('DisclosurePanelComponent', () => {
  let fixture: ComponentFixture<TestDisclosureHostComponent>;
  let host: TestDisclosureHostComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestDisclosureHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TestDisclosureHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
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
    expect(toggle.getAttribute('aria-controls')).toBe('sample-panel');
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
    expect(chevron.classList.contains('expanded')).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="sample-panel"]')).toBeNull();
  });
});
