import { useLayoutEffect } from 'react';

import { selectSection } from '../selectors.js';
import { shellStore } from '../shell-store.js';
import { sectionKey } from '../sidebar/open-sections.js';

import { useShellStore } from './useShellStore.js';

type RecalledStrip = {
    resource: string;
    /** The kind of strip whose last pick is recalled, like `request` or `message`. */
    kind: string;
    /** Named when the resource holds more than one strip. */
    strip?: string | undefined;
};

type RecalledSection = {
    section: string;
    /** Takes the resource to a section for what was asked of it: a use, an error, a result. */
    go: (section: string) => void;
    /** The reader chose a section in the strip: the next item of the kind comes up on it. */
    pick: (section: string) => void;
};

/**
 * The section of a strip whose reader compares one item after another: an item opened without a
 * section of its own comes up on the one last picked in another of its kind. `open` says which
 * section to draw for the one wanted, since not every item has them all. What the item opened on
 * is then its own, so picking elsewhere never moves it.
 */
export function useRecalledSection(
    { resource, kind, strip }: RecalledStrip,
    open: (wanted: string | undefined) => string,
): RecalledSection {
    const key = sectionKey(resource, strip);
    const own = useShellStore((state) => selectSection(state, key));
    const last = useShellStore((state) => state.lastSections[kind]);
    const section = open(own ?? last);

    useLayoutEffect(() => {
        // Nothing to hold to while the strip declared no section yet.
        if (own === null && section !== '') {
            shellStore.getState().setSection(key, section);
        }
    }, [key, own, section]);

    return {
        section,
        go: (next) => {
            shellStore.getState().setSection(key, next);
        },
        pick: (next) => {
            shellStore.getState().pickSection({ key, kind, section: next });
        },
    };
}
