import type { ResourceUri } from '@mandor/schema';
import { useRemembered } from '@mandor/ui';

import type { ActivityEntry } from '../activity-entry.js';

type Chosen = { entry: ActivityEntry; resource: ResourceUri };

type ChosenEntry = {
    selected: ActivityEntry | undefined;
    select: (entryId: string) => void;
    close: () => void;
};

/**
 * The entry of a timeline the reader opened. It is held whole, not by id alone: the buffer lets
 * the oldest go while it is being read, and what was opened stays until the reader closes it.
 */
export function useChosenEntry(
    entries: readonly ActivityEntry[],
    resource: ResourceUri,
): ChosenEntry {
    const [chosen, setChosen] = useRemembered<Chosen | null>('chosen-entry', null);
    const held = chosen?.resource === resource ? chosen.entry : undefined;

    return {
        // The buffer's own copy while it has one: an entry can still learn what became of it.
        selected: entries.find((entry) => entry.id === held?.id) ?? held,
        /** Choosing the open entry closes it. */
        select: (entryId) => {
            const entry = entries.find((each) => each.id === entryId);

            setChosen(entry === undefined || held?.id === entryId ? null : { entry, resource });
        },
        close: () => {
            setChosen(null);
        },
    };
}
