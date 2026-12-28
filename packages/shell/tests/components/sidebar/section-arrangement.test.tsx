import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider } from '@mandor/ui';
import { byPart } from '@mandor/ui/testing';
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { shellStore, Sidebar } from '../../../src/index.js';
import { sectionDraft } from '../../../src/sidebar/section-draft.js';
import { mountSidebarSearch, mountSidebarSection } from '../../support/mount-sidebar.js';

/*
 * How the person arranges the lateral, through the parts that do it: `SectionSlot`, `SectionGrip`,
 * `SectionLine`, `RestoreLayoutButton`, `section-drop`, `useSectionHeight`, `useFoldedSections`
 * and `measured-sections`.
 */

const cleanups: (() => void)[] = [];

/** The height every slot reports, by section; jsdom lays nothing out. */
let heights: Record<string, number> = {};

function mountSection(id: string, order: number, title: string, extra: object = {}): void {
    cleanups.push(mountSidebarSection({ id, order, title, body: <span>{id}</span>, ...extra }));
}

/** Three sections like the app's: the first ships folded and the middle one fills. */
function mountLateral(): void {
    mountSection('first', 10, 'shell:commandPalette', { startsFolded: true });
    mountSection('middle', 20, 'shell:listTabs', { fills: true });
    mountSection('last', 30, 'shell:settings');
    // The header the layout button stands in is drawn with a searcher.
    cleanups.push(
        mountSidebarSearch({
            field: <p>field</p>,
            minimumQuery: 2,
            owner: 'a test',
            results: <p>results</p>,
        }),
    );
    render(
        <MessagesProvider preferences={{ language: 'es' }}>
            <TooltipProvider>
                <Sidebar />
            </TooltipProvider>
        </MessagesProvider>,
    );
}

function slots(): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>('[data-part="sidebar-slot"]')];
}

function order(): string[] {
    return slots().map((slot) => slot.dataset['section'] ?? '');
}

function slot(id: string): HTMLElement {
    const found = slots().find((one) => one.dataset['section'] === id);

    if (found === undefined) {
        throw new Error(`no section ${id}`);
    }

    return found;
}

function trigger(id: string): HTMLElement {
    const button = slot(id).querySelector<HTMLElement>('[aria-expanded]');

    if (button === null) {
        throw new Error(`no title in ${id}`);
    }

    return button;
}

function panels() {
    return shellStore.getState().panels;
}

/** A drag as the browser hands it over; jsdom has neither `DragEvent` nor a data transfer. */
function dragged(carried: Map<string, string>) {
    return {
        effectAllowed: 'none',
        get types() {
            return [...carried.keys()];
        },
        setData: (type: string, value: string) => carried.set(type, value),
        getData: (type: string) => carried.get(type) ?? '',
    };
}

function drag(kind: 'dragOver' | 'drop', on: HTMLElement, transfer: object, y: number): void {
    const event = createEvent[kind](on, { dataTransfer: transfer });

    Object.defineProperty(event, 'clientY', { value: y });
    fireEvent(on, event);
}

beforeEach(() => {
    shellStore.getState().reset();
    heights = { first: 100, middle: 300, last: 200 };
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
    ) {
        return new DOMRect(0, 0, 260, heights[this.dataset['section'] ?? ''] ?? 0);
    });
});

afterEach(() => {
    cleanup();

    for (const takeDown of cleanups.splice(0)) {
        takeDown();
    }

    sectionDraft.setState({ heights: {} });
    shellStore.getState().reset();
});

describe('the sections as the app ships them', () => {
    it('folds the ones that ship folded while the person folded or opened none', () => {
        mountLateral();

        expect(trigger('first')).toHaveAttribute('aria-expanded', 'false');
        expect(trigger('middle')).toHaveAttribute('aria-expanded', 'true');

        fireEvent.click(trigger('last'));

        expect(panels().collapsedSections).toEqual(['first', 'last']);
    });

    it('keeps what the person left, even nothing folded', () => {
        shellStore.getState().setPanels({ collapsedSections: [] });
        mountLateral();

        expect(trigger('first')).toHaveAttribute('aria-expanded', 'true');
    });
});

describe('moving a section by its title', () => {
    it('goes up and down with Alt and an arrow, and a bare arrow leaves it', () => {
        mountLateral();

        fireEvent.keyDown(trigger('last'), { key: 'ArrowUp' });
        expect(order()).toEqual(['first', 'middle', 'last']);

        fireEvent.keyDown(trigger('last'), { key: 'ArrowUp', altKey: true });
        expect(order()).toEqual(['first', 'last', 'middle']);
        expect(panels().sectionOrder).toEqual(['first', 'last', 'middle']);

        fireEvent.keyDown(trigger('last'), { key: 'ArrowDown', altKey: true });
        expect(order()).toEqual(['first', 'middle', 'last']);
    });

    it('offers in its menu only the moves that lead somewhere, and the way back', () => {
        mountLateral();
        fireEvent.contextMenu(trigger('first'));

        expect(screen.queryByRole('menuitem', { name: 'Subir' })).toBeNull();
        fireEvent.click(screen.getByRole('menuitem', { name: 'Bajar' }));
        expect(order()).toEqual(['middle', 'first', 'last']);

        fireEvent.contextMenu(trigger('first'));
        fireEvent.click(screen.getByRole('menuitem', { name: 'Volver al orden inicial' }));
        expect(order()).toEqual(['first', 'middle', 'last']);
        expect(panels().sectionOrder).toBeUndefined();
    });

    it('lands where the line said when its title is dragged onto another', () => {
        const transfer = dragged(new Map());

        mountLateral();
        fireEvent.dragStart(byPart('section-grip', slot('last')), { dataTransfer: transfer });
        drag('dragOver', slot('first'), transfer, 10);

        expect(slot('first')).toHaveAttribute('data-drop', 'before');

        drag('drop', slot('first'), transfer, 10);

        expect(slot('first')).not.toHaveAttribute('data-drop');
        expect(order()).toEqual(['last', 'first', 'middle']);

        drag('dragOver', slot('middle'), transfer, 290);
        drag('drop', slot('middle'), transfer, 290);

        expect(order()).toEqual(['first', 'middle', 'last']);
    });

    it('is not taken for a section when something else is dragged over', () => {
        const transfer = dragged(new Map([['text/plain', 'x']]));

        mountLateral();
        drag('dragOver', slot('first'), transfer, 10);

        expect(slot('first')).not.toHaveAttribute('data-drop');
    });
});

describe('the line between two sections', () => {
    beforeEach(() => {
        shellStore.getState().setPanels({ collapsedSections: [] });
    });

    function lines(): HTMLElement[] {
        return screen.getAllByRole('separator', { name: 'Redimensionar sección' });
    }

    it('stands only between open sections', () => {
        shellStore.getState().setPanels({ collapsedSections: ['first'] });
        mountLateral();

        expect(lines()).toHaveLength(1);
        expect(slot('last')).toContainElement(lines()[0] ?? null);
    });

    it('previews while dragged and writes the heights only when let go', () => {
        mountLateral();
        const [line] = lines();

        if (line === undefined) {
            throw new Error('no line');
        }

        line.setPointerCapture = vi.fn();
        line.releasePointerCapture = vi.fn();
        // Left to the browser, the press would drag the title under the line instead.
        expect(fireEvent.pointerDown(line, { pointerId: 1, clientY: 100 })).toBe(false);
        fireEvent.pointerMove(line, { pointerId: 1, clientY: 140 });

        expect(slot('first')).toHaveAttribute('data-height', '140');
        expect(panels().sectionHeights).toBeUndefined();

        fireEvent.pointerUp(line, { pointerId: 1, clientY: 140 });
        fireEvent.lostPointerCapture(line, { pointerId: 1 });

        expect(panels().sectionHeights).toEqual({ first: 140 });
        expect(slot('first')).toHaveAttribute('data-height', '140');
        expect(slot('middle')).not.toHaveAttribute('data-height');
    });

    it('moves with the arrows and says the height above it', () => {
        mountLateral();
        const line = lines()[1];

        if (line === undefined) {
            throw new Error('no line');
        }

        fireEvent.focus(line);
        expect(line).toHaveAttribute('aria-valuenow', '300');

        fireEvent.keyDown(line, { key: 'ArrowUp' });
        expect(panels().sectionHeights).toEqual({ last: 208 });
    });

    it('gives its two sections back to their content on Enter and on a double click', () => {
        shellStore.getState().setPanels({ sectionHeights: { first: 120, last: 150 } });
        mountLateral();
        const [upper, lower] = lines();

        if (upper === undefined || lower === undefined) {
            throw new Error('no lines');
        }

        fireEvent.keyDown(upper, { key: 'Enter' });
        expect(panels().sectionHeights).toEqual({ last: 150 });

        fireEvent.doubleClick(lower);
        expect(panels().sectionHeights).toEqual({});
    });
});

describe('the button that restores the layout', () => {
    it('forgets order, heights and folding, and leaves the open folders', () => {
        const open = { events: { collections: ['pagos'] } };

        shellStore.setState({ openFolders: open });
        shellStore.getState().setPanels({
            collapsedSections: ['middle'],
            sectionHeights: { last: 150 },
            sectionOrder: ['last', 'first', 'middle'],
        });
        mountLateral();

        fireEvent.click(screen.getByRole('button', { name: 'Restablecer diseño' }));

        expect(order()).toEqual(['first', 'middle', 'last']);
        expect(trigger('middle')).toHaveAttribute('aria-expanded', 'true');
        expect(trigger('first')).toHaveAttribute('aria-expanded', 'false');
        expect(slot('last')).not.toHaveAttribute('data-height');
        expect(shellStore.getState().openFolders).toBe(open);
    });
});
