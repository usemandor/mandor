import type { ViewMemory } from './view-memory.js';

/**
 * What one section of a tab remembers: the memory of the tab, with every key filed under the
 * section, so two sections never read each other. A section that is not open unmounts to come
 * back, as a tab that another covers does, so it is leaving when it goes or when its tab does.
 * What it holds is held by the tab, and let go when the tab is closed.
 */
export function sectionMemory(tab: ViewMemory, section: string): ViewMemory {
    const own = { hidden: false, leaving: false };

    function filed(key: string): string {
        return `section:${section}/${key}`;
    }

    return {
        get hidden() {
            return tab.leaving ? tab.hidden : own.hidden;
        },
        get leaving() {
            return tab.leaving || own.leaving;
        },
        arrive: () => {
            own.leaving = false;
        },
        leave: (hidden) => {
            own.hidden = hidden;
            own.leaving = true;
        },
        claim: (key, away) => tab.claim(filed(key), () => own.leaving || away?.() === true),
        // Only the tab is closed: a section has nothing of its own to let go.
        dispose: () => undefined,
        hold: (key, take) => {
            tab.hold(filed(key), take);
        },
        read: <T>(key: string, start: T): T => tab.read(filed(key), start),
        subscribe: (key, heard) => tab.subscribe(filed(key), heard),
        write: (key, value) => {
            tab.write(filed(key), value);
        },
    };
}
