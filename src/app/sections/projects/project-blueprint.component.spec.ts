import {
  type ComponentFixture,
  DeferBlockBehavior,
  DeferBlockState,
  TestBed,
} from '@angular/core/testing';
import { type ProfileProjectLayer, ViewModeService } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type BlueprintNodeSelection,
  type BlueprintVariant,
  ProjectBlueprintComponent,
} from './project-blueprint.component';

describe('ProjectBlueprintComponent', () => {
  let fixture: ComponentFixture<ProjectBlueprintComponent>;
  let component: ProjectBlueprintComponent;
  let viewModeService: ViewModeService;

  const mockLayers: ProfileProjectLayer[] = [
    {
      id: 'layer-1',
      order: 1,
      code: '01',
      title: 'MAIN THREAD ANGULAR FACADE',
      subtitle: 'Signal-Friendly Services',
      nodes: [
        {
          title: 'REGEX FACADE',
          subtitle: 'Typed Request Envelope',
          role: 'Ingress Contract',
          detail: 'Wraps untrusted patterns into typed request envelopes.',
        },
        {
          title: 'BROWSER API ADAPTERS',
          subtitle: 'SSR-Safe Token Guards',
          role: 'SSR & DI Boundary',
          detail: 'Isolates browser globals behind tree-shakeable InjectionTokens.',
        },
      ],
      decisionId: 'adr-01',
    },
    {
      id: 'layer-2',
      order: 2,
      code: '02',
      title: 'WEB WORKER SANDBOX',
      subtitle: 'Off-Thread Execution',
      decisionId: 'adr-02',
    },
    {
      id: 'layer-3',
      order: 3,
      code: '03',
      title: 'PERMISSIONS & ERROR CONTRACT',
      subtitle: 'Structured Fallback Results',
      nodes: [
        {
          title: 'SAFE REGEX RESULT',
          subtitle: 'Bounded Execution',
          role: 'Bounded Output',
          detail: 'Returns discriminated match or timeout outcomes.',
        },
        {
          title: 'PERMISSION GUARD',
          subtitle: 'Typed Error Bus',
          role: 'Error Normalization',
          detail: 'Maps native rejections to actionable typed error codes.',
        },
      ],
      decisionId: 'adr-03',
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectBlueprintComponent],
    }).compileComponents();

    viewModeService = TestBed.inject(ViewModeService);
    viewModeService.effectsPaused.set(false);
    if (typeof localStorage?.removeItem === 'function') {
      localStorage.removeItem('portfolio_effects_paused');
    }

    fixture = TestBed.createComponent(ProjectBlueprintComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('projectName', 'Angular-helpers');
    fixture.componentRef.setInput('variant', 'worker-sandbox');
    fixture.componentRef.setInput('layers', mockLayers);
    fixture.componentRef.setInput('activeLayerId', 'layer-2');
    fixture.detectChanges();
  });

  afterEach(() => {
    viewModeService?.effectsPaused.set(false);
    if (typeof localStorage?.removeItem === 'function') {
      localStorage.removeItem('portfolio_effects_paused');
    }
  });

  it.each<[BlueprintVariant, number, number, number]>([
    ['worker-sandbox', 6, 4, 2],
    ['agentic-mcp', 8, 3, 1],
    ['nx-monorepo', 2, 2, 0],
  ])(
    'should dynamically toggle active and dimmed signal flow classes across layers for %s',
    (variant, expectedConnectors, expectedArrows, expectedDiamonds) => {
      fixture.componentRef.setInput('variant', variant);
      fixture.componentRef.setInput('activeLayerId', 'layer-1');
      fixture.detectChanges();

      const svg: SVGElement = fixture.nativeElement.querySelector('[data-testid="blueprint-svg"]');
      const connectors = Array.from(svg.querySelectorAll('.bp-connector'));
      const arrows = Array.from(svg.querySelectorAll('.bp-arrow'));
      const diamonds = Array.from(svg.querySelectorAll('.bp-diamond'));

      expect(connectors).toHaveLength(expectedConnectors);
      expect(arrows).toHaveLength(expectedArrows);
      expect(diamonds).toHaveLength(expectedDiamonds);

      // Layer 1 active: upper channel active, lower channel dimmed
      const upperElements = Array.from(svg.querySelectorAll('[data-flow-channel="upper"]'));
      const lowerElements = Array.from(svg.querySelectorAll('[data-flow-channel="lower"]'));
      expect(upperElements.every((el) => el.classList.contains('is-flow-active'))).toBe(true);
      expect(lowerElements.every((el) => el.classList.contains('is-flow-dimmed'))).toBe(true);

      // Layer 2 active: both upper and lower channels + diamonds active
      fixture.componentRef.setInput('activeLayerId', 'layer-2');
      fixture.detectChanges();
      expect(connectors.every((el) => el.classList.contains('is-flow-active'))).toBe(true);
      expect(arrows.every((el) => el.classList.contains('is-flow-active'))).toBe(true);
      expect(diamonds.every((el) => el.classList.contains('is-flow-active'))).toBe(true);

      // Layer 3 active: upper channel dimmed, lower channel active
      fixture.componentRef.setInput('activeLayerId', 'layer-3');
      fixture.detectChanges();
      expect(upperElements.every((el) => el.classList.contains('is-flow-dimmed'))).toBe(true);
      expect(lowerElements.every((el) => el.classList.contains('is-flow-active'))).toBe(true);
    }
  );

  it('should render 4 interactive sibling subnodes without nesting interactive roles', () => {
    const subnodes = fixture.nativeElement.querySelectorAll('[data-testid="blueprint-subnode"]');
    expect(subnodes).toHaveLength(4);

    for (const subnode of subnodes) {
      expect(subnode.getAttribute('role')).toBe('button');
      expect(subnode.getAttribute('tabindex')).toBe('0');
      expect(subnode.getAttribute('aria-pressed')).toBe('false');
      expect(subnode.closest('[data-testid="blueprint-layer"]')).toBeNull();
    }
  });

  it('should emit layerSelected and nodeSelected on subnode click and render compact detail card', async () => {
    expect(fixture.nativeElement.querySelector('app-blueprint-node-card')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="blueprint-node-card"]')).toBeNull();

    const layerSpy = vi.fn();
    const nodeSpy = vi.fn();
    component.layerSelected.subscribe(layerSpy);
    component.nodeSelected.subscribe(nodeSpy);

    const subnodes = fixture.nativeElement.querySelectorAll('[data-testid="blueprint-subnode"]');
    subnodes[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(layerSpy).toHaveBeenCalledWith('layer-1');
    expect(nodeSpy).toHaveBeenCalledWith({ layerId: 'layer-1', nodeIndex: 0 });

    fixture.componentRef.setInput('activeLayerId', 'layer-1');
    fixture.componentRef.setInput('activeNode', {
      layerId: 'layer-1',
      nodeIndex: 0,
    } satisfies BlueprintNodeSelection);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(subnodes[0].getAttribute('aria-pressed')).toBe('true');
    expect(subnodes[0].classList.contains('is-active')).toBe(true);

    const card = fixture.nativeElement.querySelector('[data-testid="blueprint-node-card"]');
    expect(card).toBeTruthy();
    expect(card.querySelector('[data-testid="blueprint-node-title"]').textContent).toContain(
      'REGEX FACADE'
    );
    expect(card.querySelector('[data-testid="blueprint-node-role"]').textContent).toContain(
      'Ingress Contract'
    );
    expect(card.querySelector('[data-testid="blueprint-node-detail"]').textContent).toContain(
      'Wraps untrusted patterns into typed request envelopes.'
    );

    const closeBtn: HTMLButtonElement = card.querySelector('[data-testid="blueprint-node-close"]');
    closeBtn.click();
    expect(nodeSpy).toHaveBeenLastCalledWith(null);

    fixture.componentRef.setInput('activeNode', null);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="blueprint-node-card"]')).toBeNull();
  });

  it('should support Enter, Space, Arrow, Home, and End keyboard navigation across subnodes', () => {
    const layerSpy = vi.fn();
    const nodeSpy = vi.fn();
    component.layerSelected.subscribe(layerSpy);
    component.nodeSelected.subscribe(nodeSpy);

    const subnodes: SVGGElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="blueprint-subnode"]')
    );

    const dispatchKey = (el: Element, key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      el.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    };

    dispatchKey(subnodes[0], 'Enter');
    expect(nodeSpy).toHaveBeenLastCalledWith({ layerId: 'layer-1', nodeIndex: 0 });

    dispatchKey(subnodes[0], 'ArrowRight');
    expect(nodeSpy).toHaveBeenLastCalledWith({ layerId: 'layer-1', nodeIndex: 1 });

    dispatchKey(subnodes[1], 'ArrowDown');
    expect(layerSpy).toHaveBeenLastCalledWith('layer-3');
    expect(nodeSpy).toHaveBeenLastCalledWith({ layerId: 'layer-3', nodeIndex: 0 });

    dispatchKey(subnodes[2], 'End');
    expect(nodeSpy).toHaveBeenLastCalledWith({ layerId: 'layer-3', nodeIndex: 1 });

    dispatchKey(subnodes[3], 'Home');
    expect(layerSpy).toHaveBeenLastCalledWith('layer-1');
    expect(nodeSpy).toHaveBeenLastCalledWith({ layerId: 'layer-1', nodeIndex: 0 });

    dispatchKey(subnodes[0], ' ');
    expect(nodeSpy).toHaveBeenLastCalledWith({ layerId: 'layer-1', nodeIndex: 0 });
  });

  it('should fall back to subtitle when a subnode omits optional role and detail fields', async () => {
    const legacyLayers: ProfileProjectLayer[] = mockLayers.map((layer) => ({
      ...layer,
      nodes: layer.nodes?.map(({ title, subtitle }) => ({ title, subtitle })),
    }));

    fixture.componentRef.setInput('layers', legacyLayers);
    fixture.componentRef.setInput('activeLayerId', 'layer-1');
    fixture.componentRef.setInput('activeNode', { layerId: 'layer-1', nodeIndex: 0 });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector('[data-testid="blueprint-node-card"]');
    expect(card).toBeTruthy();
    expect(card.querySelector('[data-testid="blueprint-node-role"]')).toBeNull();
    expect(card.querySelector('[data-testid="blueprint-node-detail"]').textContent.trim()).toBe(
      'Typed Request Envelope'
    );
  });

  it('should keep the live status region mounted before selection and update it on subnode changes', async () => {
    const statusRegion: HTMLElement | null = fixture.nativeElement.querySelector(
      '[data-testid="blueprint-node-status"]'
    );
    expect(statusRegion).toBeTruthy();
    expect(statusRegion?.getAttribute('role')).toBe('status');
    expect(statusRegion?.getAttribute('aria-live')).toBe('polite');
    expect(statusRegion?.getAttribute('aria-atomic')).toBe('true');
    expect(statusRegion?.textContent?.trim()).toBe('');

    fixture.componentRef.setInput('activeLayerId', 'layer-1');
    fixture.componentRef.setInput('activeNode', { layerId: 'layer-1', nodeIndex: 0 });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const card: HTMLElement | null = fixture.nativeElement.querySelector(
      '[data-testid="blueprint-node-card"]'
    );
    expect(card?.getAttribute('aria-live')).toBeNull();
    expect(card?.getAttribute('aria-atomic')).toBeNull();
    expect(statusRegion?.textContent?.trim()).toBe(
      'REGEX FACADE — Ingress Contract — Wraps untrusted patterns into typed request envelopes.'
    );

    fixture.componentRef.setInput('activeLayerId', 'layer-3');
    fixture.componentRef.setInput('activeNode', { layerId: 'layer-3', nodeIndex: 1 });
    fixture.detectChanges();

    expect(statusRegion?.textContent?.trim()).toBe(
      'PERMISSION GUARD — Error Normalization — Maps native rejections to actionable typed error codes.'
    );

    fixture.componentRef.setInput('activeNode', null);
    fixture.detectChanges();

    expect(statusRegion?.textContent?.trim()).toBe('');
    expect(
      fixture.nativeElement.querySelector('[data-testid="blueprint-node-status"]')
    ).toBeTruthy();
  });

  it('should restore focus to the originating subnode when closing the detail card', async () => {
    fixture.componentRef.setInput('activeLayerId', 'layer-1');
    fixture.componentRef.setInput('activeNode', { layerId: 'layer-1', nodeIndex: 1 });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const subnodes: SVGGElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="blueprint-subnode"]')
    );
    const focusSpy = vi.spyOn(subnodes[1], 'focus');

    const closeBtn: HTMLButtonElement = fixture.nativeElement.querySelector(
      '[data-testid="blueprint-node-close"]'
    );
    closeBtn.click();
    fixture.componentRef.setInput('activeNode', null);
    fixture.detectChanges();

    await Promise.resolve();
    expect(focusSpy).toHaveBeenCalledTimes(1);
  });

  it('should fall back to focusing the active layer node if the originating subnode is absent on close', async () => {
    fixture.componentRef.setInput('activeLayerId', 'layer-2');
    fixture.componentRef.setInput('activeNode', { layerId: 'layer-2', nodeIndex: 0 });
    fixture.detectChanges();

    const layerNodes: SVGGElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="blueprint-layer"]')
    );
    const layerFocusSpy = vi.spyOn(layerNodes[1], 'focus');

    component.clearSelectedNode();
    await Promise.resolve();

    expect(layerFocusSpy).toHaveBeenCalledTimes(1);
  });

  it('should synchronize the blueprint pause button with ViewModeService in inline and lightbox modes', () => {
    const shell: HTMLElement = fixture.nativeElement.querySelector(
      '[data-testid="project-blueprint"]'
    );
    const toggleBtn: HTMLButtonElement = fixture.nativeElement.querySelector(
      '[data-testid="blueprint-effects-toggle"]'
    );

    expect(shell.getAttribute('data-effects-paused')).toBe('false');
    expect(toggleBtn.getAttribute('aria-label')).toBe('Pause ambient effects');
    expect(toggleBtn.getAttribute('title')).toBe('Pause ambient effects');
    expect(toggleBtn.getAttribute('aria-pressed')).toBeNull();

    toggleBtn.click();
    fixture.detectChanges();

    expect(viewModeService.effectsPaused()).toBe(true);
    expect(shell.getAttribute('data-effects-paused')).toBe('true');
    expect(toggleBtn.getAttribute('aria-label')).toBe('Resume ambient effects');
    expect(toggleBtn.getAttribute('title')).toBe('Resume ambient effects');

    // Lightbox mode (expandable = false) still renders the synchronized pause control
    fixture.componentRef.setInput('expandable', false);
    fixture.componentRef.setInput('expanded', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="inspect-diagram-btn"]')).toBeNull();
    const lightboxToggle: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      '[data-testid="blueprint-effects-toggle"]'
    );
    expect(lightboxToggle).toBeTruthy();
    expect(lightboxToggle?.getAttribute('aria-label')).toBe('Resume ambient effects');

    lightboxToggle?.click();
    fixture.detectChanges();

    expect(viewModeService.effectsPaused()).toBe(false);
    expect(shell.getAttribute('data-effects-paused')).toBe('false');
  });

  it('should guard focus restoration if destroyed before clearSelectedNode microtask runs', async () => {
    fixture.componentRef.setInput('activeLayerId', 'layer-1');
    fixture.componentRef.setInput('activeNode', {
      layerId: 'layer-1',
      nodeIndex: 0,
    } satisfies BlueprintNodeSelection);
    fixture.detectChanges();

    const subnodes: SVGGElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="blueprint-subnode"]')
    );
    const focusSpy = vi.spyOn(subnodes[0], 'focus');

    component.clearSelectedNode();
    fixture.destroy();

    await Promise.resolve();

    expect(focusSpy).not.toHaveBeenCalled();
  });
});

describe('ProjectBlueprintComponent deferred subnode fallback (manual defer)', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('should render inline loading and error fallbacks for the deferred subnode detail card', async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectBlueprintComponent],
      deferBlockBehavior: DeferBlockBehavior.Manual,
    }).compileComponents();

    const fixture = TestBed.createComponent(ProjectBlueprintComponent);
    fixture.componentRef.setInput('projectName', 'Angular-helpers');
    fixture.componentRef.setInput('layers', [
      {
        id: 'layer-1',
        order: 1,
        code: '01',
        title: 'MAIN THREAD FACADE',
        subtitle: 'Signal-Friendly Services',
        nodes: [
          {
            title: 'REGEX FACADE',
            subtitle: 'Typed Request Envelope',
            role: 'Ingress Contract',
            detail: 'Wraps untrusted patterns into typed request envelopes.',
          },
          {
            title: 'BROWSER API ADAPTERS',
            subtitle: 'SSR-Safe Token Guards',
          },
        ],
        decisionId: 'adr-01',
      },
    ]);
    fixture.componentRef.setInput('activeLayerId', 'layer-1');
    fixture.componentRef.setInput('activeNode', {
      layerId: 'layer-1',
      nodeIndex: 0,
    } satisfies BlueprintNodeSelection);
    fixture.detectChanges();

    const deferBlocks = await fixture.getDeferBlocks();
    expect(deferBlocks.length).toBe(1);

    await deferBlocks[0].render(DeferBlockState.Loading);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="blueprint-subnode-defer-loading"]')
    ).toBeTruthy();

    await deferBlocks[0].render(DeferBlockState.Error);
    fixture.detectChanges();
    const errorEl = fixture.nativeElement.querySelector(
      '[data-testid="blueprint-subnode-defer-error"]'
    ) as HTMLElement | null;
    expect(errorEl).toBeTruthy();
    expect(errorEl?.querySelector('[role="alert"]')).toBeTruthy();
    expect(errorEl?.querySelector('[data-testid="blueprint-subnode-defer-retry"]')).toBeTruthy();
  });
});
