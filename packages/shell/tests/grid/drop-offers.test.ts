import { ROOT_GROUP_ID, type GridNode } from '@mandor/ipc';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { dropOffersOf } from '../../src/grid/drop-offers.js';

type Heard = Parameters<Parameters<Parameters<typeof dropOffersOf>[0]['onWillShowOverlay']>[0]>[0];

const GRID: GridNode = {
    kind: 'leaf',
    id: ROOT_GROUP_ID,
    activeTab: 'a',
    tabs: ['a', 'b', 'c'].map((id) => ({ id, kind: 'doc', resource: `mandor://demo/doc/${id}` })),
};

/** A view that keeps the one listener, and lets it go when asked. */
function viewOf() {
    let listener: ((event: Heard) => void) | undefined;

    return {
        api: {
            onWillShowOverlay: (heard: (event: Heard) => void) => {
                listener = heard;

                return {
                    dispose: () => {
                        listener = undefined;
                    },
                };
            },
        },
        /** The first tab carried over another one with a finger, on the side given. */
        over: (position: 'left' | 'right') => {
            const preventDefault = vi.fn();

            listener?.({
                getData: () => ({ groupId: ROOT_GROUP_ID, panelId: 'a' }),
                group: { id: ROOT_GROUP_ID },
                kind: 'tab',
                nativeEvent: new MouseEvent('pointermove', { clientX: 5, clientY: 5 }),
                position,
                preventDefault,
            });

            return preventDefault.mock.calls.length > 0;
        },
    };
}

/** What the page says lies under the finger: a part of the tab of that name. */
function lying(tabId: string): void {
    const tab = document.createElement('div');
    const name = tab.appendChild(document.createElement('span'));

    tab.className = 'dv-tab';
    tab.dataset['tabPanelId'] = tabId;
    document.elementFromPoint = () => name;
}

/** The test document measures nothing, so it has no answer of its own to put back. */
afterEach(() => {
    Reflect.deleteProperty(document, 'elementFromPoint');
});

describe('taking away the marks of places that change nothing', () => {
    /** A finger keeps targeting the tab it lifted, so the page is asked what lies under it. */
    it('asks the page which tab a finger is over', () => {
        const view = viewOf();
        const stop = dropOffersOf(view.api, () => GRID);

        lying('b');
        expect(view.over('left')).toBe(true);
        expect(view.over('right')).toBe(false);
        lying('c');
        expect(view.over('left')).toBe(false);
        stop();
        lying('b');
        expect(view.over('left')).toBe(false);
    });
});
