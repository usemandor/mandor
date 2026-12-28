import { askArrival, sectionKey, shellStore } from '@mandor/shell';

import type { UseSpot } from './spot-of-pointer.js';

/**
 * Turns the strips of a thing that was just opened to the part of a call, and asks to be taken
 * to it. Called once the tab is in the grid: opening one lets go of the sections nothing shows.
 */
export function arriveAt(resource: string, name: string, spot: UseSpot): void {
    const { setSection } = shellStore.getState();
    const { after, part, row, strips = {} } = spot;

    Object.entries(strips).forEach(([strip, shown]) => {
        setSection(sectionKey(resource, strip), shown);
    });
    askArrival({ resource, part, name, row, after });
}
