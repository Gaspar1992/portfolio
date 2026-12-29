import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { ProfileProjectLayer } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type BlueprintNodeSelection,
  type BlueprintVariant,
  ProjectBlueprintComponent,
} from './project-blueprint.component';

describe('ProjectBlueprintComponent', () => {
  let fixture: ComponentFixture<ProjectBlueprintComponent>;
  let component: ProjectBlueprintComponent;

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

    fixture = TestBed.createComponent(ProjectBlueprintComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('projectName', 'Angular-helpers');
    fixture.componentRef.setInput('variant', 'worker-sandbox');
    fixture.componentRef.setInput('layers', mockLayers);
    fixture.componentRef.setInput('activeLayerId', 'layer-2');
    fixture.detectChanges();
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

  it('should emit layerSelected and nodeSelected on subnode click and render compact detail card', () => {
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

  it('should fall back to subtitle when a subnode omits optional role and detail fields', () => {
    const legacyLayers: ProfileProjectLayer[] = mockLayers.map((layer) => ({
      ...layer,
      nodes: layer.nodes?.map(({ title, subtitle }) => ({ title, subtitle })),
    }));

    fixture.componentRef.setInput('layers', legacyLayers);
    fixture.componentRef.setInput('activeLayerId', 'layer-1');
    fixture.componentRef.setInput('activeNode', { layerId: 'layer-1', nodeIndex: 0 });
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector('[data-testid="blueprint-node-card"]');
    expect(card).toBeTruthy();
    expect(card.querySelector('[data-testid="blueprint-node-role"]')).toBeNull();
    expect(card.querySelector('[data-testid="blueprint-node-detail"]').textContent.trim()).toBe(
      'Typed Request Envelope'
    );
  });

  it('should restore focus to the previously selected subnode when dismissing the detail card', async () => {
    fixture.componentRef.setInput('activeLayerId', 'layer-1');
    fixture.componentRef.setInput('activeNode', {
      layerId: 'layer-1',
      nodeIndex: 1,
    } satisfies BlueprintNodeSelection);
    fixture.detectChanges();

    const subnodes: SVGGElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="blueprint-subnode"]')
    );
    const focusSpy = vi.spyOn(subnodes[1], 'focus');

    const closeBtn: HTMLButtonElement = fixture.nativeElement.querySelector(
      '[data-testid="blueprint-node-close"]'
    );
    closeBtn.focus();
    closeBtn.click();

    fixture.componentRef.setInput('activeNode', null);
    fixture.detectChanges();

    await Promise.resolve();

    expect(focusSpy).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(subnodes[1]);
  });

  it('should fall back to focusing the active layer when dismissing without a matching subnode', async () => {
    fixture.componentRef.setInput('activeLayerId', 'layer-2');
    fixture.componentRef.setInput('activeNode', null);
    fixture.detectChanges();

    const layers: SVGGElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="blueprint-layer"]')
    );
    const layerFocusSpy = vi.spyOn(layers[1], 'focus');

    component.clearSelectedNode();
    await Promise.resolve();

    expect(layerFocusSpy).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(layers[1]);
  });

  it('should guard focus restoration if destroyed before the microtask runs', async () => {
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
