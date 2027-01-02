import { onOriginLeft } from '../origin/origin-scope.js';
import type { Tab } from './tab.js';

/** The last name each open thing was known by, by the kind of its tab and what it looks at. */
const KNOWN = new Map<string, string>();

onOriginLeft(() => {
    KNOWN.clear();
});

function keyOf({ kind, resource }: Pick<Tab, 'kind' | 'resource'>): string {
    return `${kind} ${resource}`;
}

/**
 * The title its kind gives a tab, or the last one it gave while the tab was open. A thing deleted
 * here or by somebody else has no name to look up any more, and its tab stays open saying so: it
 * still says which one it was.
 */
export function titleOrKnown(
    tab: Pick<Tab, 'kind' | 'resource'>,
    title: string | null,
): string | null {
    if (title === null) {
        return null;
    }

    if (title === '') {
        return KNOWN.get(keyOf(tab)) ?? '';
    }

    KNOWN.set(keyOf(tab), title);

    return title;
}

/** The last tab on a thing left the window: nothing asks for its name any more. */
export function forgetTitle(tab: Pick<Tab, 'kind' | 'resource'>): void {
    KNOWN.delete(keyOf(tab));
}
