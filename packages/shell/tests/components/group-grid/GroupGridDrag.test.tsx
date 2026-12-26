import { MessagesProvider } from '@mandor/i18n';
import { leavesOf, ROOT_GROUP_ID } from '@mandor/ipc';
import { dragTabOnto, holdDrag } from '@mandor/shell/testing';
import { TooltipProvider } from '@mandor/ui';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GroupGrid, shellStore, type Tab, useTab } from '../../../src/index.js';
import { declareTabKindSpec } from '../../../src/testing/tab-kind.js';

function ShownResource() {
    return <p>{`Contenido de ${useTab().resource}`}</p>;
}

const UNREGISTER: (() => void)[] = [];

function tabFor(id: string): Tab {
    return { id, kind: 'doc', resource: `mandor://demo/payments/doc/${id}.md` };
}

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <MessagesProvider preferences={{ language: 'es' }}>
            <TooltipProvider>{children}</TooltipProvider>
        </MessagesProvider>
    );
}

/** Two groups side by side, one tab in each, which is the smallest window a drag can cross. */
function scene(): void {
    shellStore.getState().reset();
    shellStore.getState().openTab(ROOT_GROUP_ID, tabFor('one'));

    const right = shellStore.getState().splitGroup(ROOT_GROUP_ID, 'row');

    shellStore.getState().openTab(right, tabFor('two'));
}

function draw() {
    return render(<GroupGrid />, { wrapper: Wrapper });
}

function tabOf(name: string): Element {
    const tab = screen.getByText(name).closest('.dv-tab');

    if (tab === null) {
        throw new Error(`the window is drawing no tab for ${name}`);
    }

    return tab;
}

afterEach(() => {
    // The window goes first: resetting a store under a mounted tree is an update outside act.
    cleanup();

    for (const unregister of UNREGISTER.splice(0)) {
        unregister();
    }
});

beforeEach(() => {
    UNREGISTER.push(
        declareTabKindSpec({
            id: 'doc',
            closable: true,
            icon: 'file',
            body: <ShownResource />,
            title: (resource) => resource.slice(resource.lastIndexOf('/') + 1),
        }),
    );
});

/** The element of the window the drag is held over, which has to be there. */
function part(container: Element, selector: string, index = 0): Element {
    const found = container.querySelectorAll(selector)[index];

    if (found === undefined) {
        throw new Error(`the window is drawing no ${selector}`);
    }

    return found;
}

function tabsOfGroups(): string[][] {
    return leavesOf(shellStore.getState().grid).map((leaf) => leaf.tabs.map((tab) => tab.id));
}

/** One group with the tabs named, the first of them in front. */
function alone(...ids: string[]): void {
    shellStore.getState().reset();

    for (const id of ids) {
        shellStore.getState().openTab(ROOT_GROUP_ID, tabFor(id));
    }
}

describe('dragging a tab between the groups of the window', () => {
    /** The window keeps the tree, so a tab let go on another strip belongs to that group now. */
    it('moves the tab to the group it was dropped on, and closes the one it left empty', async () => {
        scene();

        const { container } = draw();
        const groups = [...container.querySelectorAll('.dv-groupview')];

        await dragTabOnto(tabOf('one.md'), groups[1] ?? container);

        const [left] = leavesOf(shellStore.getState().grid);

        expect(leavesOf(shellStore.getState().grid)).toHaveLength(1);
        expect(left?.tabs.map((tab) => tab.id)).toEqual(['two', 'one']);
    });

    /** Dragging a tab is choosing it: the one opened only to look at it arrives kept. */
    it('keeps the tab it carries', async () => {
        scene();
        shellStore.getState().openTab(ROOT_GROUP_ID, tabFor('three'), { preview: true });

        const { container } = draw();
        const groups = [...container.querySelectorAll('.dv-groupview')];

        await dragTabOnto(tabOf('three.md'), groups[1] ?? container);

        expect(JSON.stringify(shellStore.getState().grid)).not.toContain('preview');
    });

    /** Let go on the middle a tab joins the strip; let go on an edge it takes half the room. */
    it('splits the group along the edge the tab was let go on', async () => {
        scene();

        const { container } = draw();
        const groups = [...container.querySelectorAll('.dv-groupview')];

        await dragTabOnto(tabOf('one.md'), groups[1] ?? container, 'bottom');

        expect(shellStore.getState().grid).toMatchObject({
            axis: 'column',
            children: [
                { kind: 'leaf', tabs: [{ id: 'two' }] },
                { kind: 'leaf', tabs: [{ id: 'one' }] },
            ],
        });
    });
});

describe('the places a drag marks', () => {
    it('marks nothing for the only tab over what it shows, and letting go changes nothing', async () => {
        alone('one');

        const { container } = draw();
        const before = shellStore.getState().grid;
        const content = part(container, '.dv-content-container');
        const middle = await holdDrag(tabOf('one.md'), content);

        await middle.release();

        const edge = await holdDrag(tabOf('one.md'), content, 'right');

        await edge.release();

        expect([middle.marked, edge.marked]).toEqual([false, false]);
        expect(shellStore.getState().grid).toEqual(before);
    });

    it('marks a half of its own group when another tab stays, and never the whole', async () => {
        alone('one', 'two');

        const { container } = draw();
        const content = part(container, '.dv-content-container');
        const middle = await holdDrag(tabOf('one.md'), content);

        await middle.release();

        const edge = await holdDrag(tabOf('one.md'), content, 'right');

        await edge.release();

        expect([middle.marked, edge.marked]).toEqual([false, true]);
        expect(tabsOfGroups()).toEqual([['two'], ['one']]);
    });

    it('takes no tab on the edge of the grid', async () => {
        alone('one', 'two');

        const { container } = draw();
        const held = await holdDrag(tabOf('one.md'), part(container, '.dv-dockview'), 'right');

        await held.release();

        expect(held.marked).toBe(false);
        expect(tabsOfGroups()).toEqual([['one', 'two']]);
    });

    it('marks the side of another tab and leaves the tab there', async () => {
        alone('one', 'two', 'three');

        const { container } = draw();
        const still = await holdDrag(tabOf('one.md'), part(container, '.dv-tab', 1), 'left');

        await still.release();

        const moved = await holdDrag(tabOf('one.md'), part(container, '.dv-tab', 2), 'left');

        await moved.release();

        expect([still.marked, moved.marked]).toEqual([false, true]);
        expect(tabsOfGroups()).toEqual([['two', 'one', 'three']]);
    });

    it('passes a tab to the group whose band it was let go on', async () => {
        scene();

        const { container } = draw();
        const held = await holdDrag(tabOf('one.md'), part(container, '.dv-void-container', 1));

        await held.release();

        expect(held.marked).toBe(true);
        expect(tabsOfGroups()).toEqual([['two', 'one']]);
    });

    /** GroupDragGhost is drawn here: the library's own label speaks English whatever the window does. */
    it('says how many tabs a dragged group carries, and takes it to half of another', async () => {
        scene();
        shellStore.getState().openTab(ROOT_GROUP_ID, tabFor('three'));

        const { container } = draw();
        const held = await holdDrag(
            part(container, '.dv-void-container'),
            part(container, '.dv-content-container', 1),
            'bottom',
        );

        expect(held.pictured).toBe('2 pestañas');
        await held.release();
        expect(shellStore.getState().grid).toMatchObject({
            axis: 'column',
            children: [
                { kind: 'leaf', tabs: [{ id: 'two' }] },
                { kind: 'leaf', tabs: [{ id: 'one' }, { id: 'three' }] },
            ],
        });
    });

    it('counts a group of one tab in the singular', async () => {
        scene();

        const { container } = draw();
        const held = await holdDrag(
            part(container, '.dv-void-container'),
            part(container, '.dv-void-container'),
        );

        expect(held.pictured).toBe('1 pestaña');
        expect(held.marked).toBe(false);
        await held.release();
    });
});
