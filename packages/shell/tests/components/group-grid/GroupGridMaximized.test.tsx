import { MessagesProvider } from '@mandor/i18n';
import { leavesOf, ROOT_GROUP_ID, type GridNode } from '@mandor/ipc';
import { dragTabOnto, holdDrag } from '@mandor/shell/testing';
import { TooltipProvider } from '@mandor/ui';
import { act, cleanup, render, screen } from '@testing-library/react';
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

/** The root with two tabs and one tab beside it, their shares apart, and the root alone on screen. */
function maximized(): { right: string } {
    shellStore.getState().reset();
    shellStore.getState().openTab(ROOT_GROUP_ID, tabFor('one'));

    const right = shellStore.getState().splitGroup(ROOT_GROUP_ID, 'row');

    shellStore.getState().openTab(right, tabFor('two'));
    shellStore.getState().openTab(ROOT_GROUP_ID, tabFor('three'));
    shellStore.getState().resizeGrid([], 0, 20);
    shellStore.getState().focusGroup(ROOT_GROUP_ID);
    shellStore.getState().toggleMaximized();

    return { right };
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

function part(container: Element, selector: string): Element {
    const found = container.querySelector(selector);

    if (found === null) {
        throw new Error(`the window is drawing no ${selector}`);
    }

    return found;
}

function tabsOfGroups(): string[][] {
    return leavesOf(shellStore.getState().grid).map((leaf) => leaf.tabs.map((tab) => tab.id));
}

function sizesOf(grid: GridNode): readonly number[] {
    return grid.kind === 'branch' ? grid.sizes : [];
}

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

afterEach(() => {
    // The window goes first: resetting a store under a mounted tree is an update outside act.
    cleanup();

    for (const unregister of UNREGISTER.splice(0)) {
        unregister();
    }
});

describe('dragging inside a maximised group', () => {
    it('reorders its tabs and leaves the rest of the window as it was', async () => {
        maximized();

        const sizes = sizesOf(shellStore.getState().grid);

        draw();

        const held = await holdDrag(tabOf('one.md'), tabOf('three.md'), 'right');

        await held.release();

        expect(tabsOfGroups()).toEqual([['three', 'one'], ['two']]);
        expect(sizesOf(shellStore.getState().grid)).toEqual(sizes);
        expect(shellStore.getState().maximizedGroupId).toBe(ROOT_GROUP_ID);
    });

    it('splits that group inside the tree when a tab is let go on its edge', async () => {
        maximized();

        const sizes = sizesOf(shellStore.getState().grid);
        const { container } = draw();

        await dragTabOnto(tabOf('one.md'), part(container, '.dv-groupview'), 'bottom');

        expect(shellStore.getState().grid).toMatchObject({
            axis: 'row',
            children: [
                {
                    axis: 'column',
                    children: [
                        { id: ROOT_GROUP_ID, tabs: [{ id: 'three' }] },
                        { tabs: [{ id: 'one' }] },
                    ],
                },
                { tabs: [{ id: 'two' }] },
            ],
        });
        expect(sizesOf(shellStore.getState().grid)).toEqual(sizes);
        expect(shellStore.getState().maximizedGroupId).toBeNull();
    });
});

describe('opening something of another group while one is maximised', () => {
    it('draws the whole window again, with that group in front', () => {
        const { right } = maximized();
        const { container } = draw();

        act(() => {
            shellStore.getState().openTab(ROOT_GROUP_ID, tabFor('two'));
        });

        expect(container.querySelectorAll('.dv-groupview')).toHaveLength(2);
        expect(shellStore.getState().activeGroupId).toBe(right);
        expect(shellStore.getState().maximizedGroupId).toBeNull();
    });
});
