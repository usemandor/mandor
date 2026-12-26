import type { GridNode } from '@mandor/ipc';
import type { DockviewWillShowOverlayLocationEvent } from 'dockview';

import { dropChanges } from './drop-changes.js';

/** What is read of a place the view is about to mark, and the one way to take the mark away. */
type Offered = Pick<
    DockviewWillShowOverlayLocationEvent,
    'kind' | 'position' | 'preventDefault'
> & {
    getData: () => { groupId: string; panelId: string | null } | undefined;
    group: { id: string } | undefined;
    nativeEvent: Pointer;
};

/** A mouse drag or a finger, as much of either as tells what it is over. */
type Pointer = Pick<PointerEvent, 'clientX' | 'clientY' | 'target' | 'type'>;

/** The one thing asked of the view: to be told before it marks anything. */
type OfferingView = {
    onWillShowOverlay: (listener: (event: Offered) => void) => { dispose: () => void };
};

/**
 * What the pointer is over. A mouse drag targets it; a finger or a pen keeps targeting the tab it
 * lifted, so the page is asked what lies under it.
 */
function under(event: Pointer): EventTarget | null {
    if (event.type.startsWith('drag')) {
        return event.target;
    }

    return document.elementFromPoint(event.clientX, event.clientY);
}

/** The tab under the pointer: the panel the event carries is the one in front of the group. */
function tabUnder(event: Pointer): string | undefined {
    const pointed = under(event);

    if (!(pointed instanceof Element)) {
        return undefined;
    }

    return pointed.closest<HTMLElement>('.dv-tab')?.dataset['tabPanelId'];
}

/**
 * Takes away every mark of a place where letting go would change nothing, or not what the mark
 * says. Without its mark the place takes nothing. The tree is asked for at the time of the drag.
 */
export function dropOffersOf(api: OfferingView, grid: () => GridNode): () => void {
    const heard = api.onWillShowOverlay((event) => {
        const from = event.getData();

        if (from === undefined || event.group === undefined) {
            return;
        }

        const offered = dropChanges(grid(), {
            from,
            groupId: event.group.id,
            kind: event.kind,
            overId: tabUnder(event.nativeEvent),
            position: event.position,
        });

        if (!offered) {
            event.preventDefault();
        }
    });

    return () => {
        heard.dispose();
    };
}
