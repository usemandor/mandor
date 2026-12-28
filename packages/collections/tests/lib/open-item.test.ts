import { leavesOf } from '@mandor/ipc';
import { originName, selectTabs, shellStore, selectOpenResources } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { itemResource } from '../../src/lib/item-resource.js';
// `openItem` shows its tab through `show-collection-tab`.
import { openItem } from '../../src/lib/open-item.js';

const WORKSPACE = 'events';

function resourceOf(path: string): string {
    return itemResource(originName(), WORKSPACE, path);
}

beforeEach(() => {
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: WORKSPACE });
});

afterEach(() => {
    shellStore.getState().reset();
});

describe('opening an item', () => {
    it('opens the item once however many times it is asked for', () => {
        openItem(WORKSPACE, 'pedidos/cobrar');
        openItem(WORKSPACE, 'pedidos/cobrar');

        expect(selectTabs(shellStore.getState()).map((tab) => tab.resource)).toEqual([
            resourceOf('pedidos/cobrar'),
        ]);
    });

    /**
     * A move rewrites the resource of the tab and leaves the id it was born under, so the id the
     * opener derives from the new path finds nothing: the tab that already shows the item is the
     * one to show, not a second one of the same file.
     */
    it('shows the tab that already holds the item after the item moved under a new path', () => {
        openItem(WORKSPACE, 'pedidos/new-request');
        shellStore
            .getState()
            .moveResource(resourceOf('pedidos/new-request'), resourceOf('pedidos/crear-pedido'));
        openItem(WORKSPACE, 'pedidos/crear-pedido');

        expect(selectTabs(shellStore.getState()).map((tab) => tab.resource)).toEqual([
            resourceOf('pedidos/crear-pedido'),
        ]);
    });

    it('opens an item of an origin whose name is only a sign', () => {
        shellStore.getState().setOrigins([{ id: 'local', name: '🚀', kind: 'local' }]);

        openItem(WORKSPACE, 'pedidos/cobrar');

        expect(selectTabs(shellStore.getState()).map((tab) => tab.resource)).toEqual([
            resourceOf('pedidos/cobrar'),
        ]);
    });

    it('opens the item beside when asked, and only shows the tab it already has', () => {
        openItem(WORKSPACE, 'pedidos/cobrar');
        openItem(WORKSPACE, 'pedidos/crear', { aside: true });

        expect(leavesOf(shellStore.getState().grid)).toHaveLength(2);

        openItem(WORKSPACE, 'pedidos/cobrar', { aside: true });

        expect(selectOpenResources(shellStore.getState())).toHaveLength(2);
    });

    it('keeps two different items as two tabs', () => {
        openItem(WORKSPACE, 'pedidos/cobrar');
        openItem(WORKSPACE, 'pedidos/anular');

        expect(selectTabs(shellStore.getState())).toHaveLength(2);
    });

    it('opens the item on the section asked for', () => {
        openItem(WORKSPACE, 'pedidos/cobrar', { section: 'body' });

        expect(Object.values(shellStore.getState().sections)).toContain('body');
    });
});
