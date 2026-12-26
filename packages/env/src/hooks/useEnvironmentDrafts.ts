import type { Environment } from '@mandor/schema';
import { useState } from 'react';

import { scheduleRowWrite } from '../lib/environment-row-write.js';

type EnvironmentDrafts = {
    /** Writes what was typed in a row, and holds it until its file does. */
    change: (next: Environment) => void;
    /** Forgets what a row held: one just made under an id that was used before starts clean. */
    drop: (environmentId: string) => void;
    /** A row as it reads: what was typed and is on its way, over what the store holds. */
    shownOf: (stored: Environment | undefined) => Environment | undefined;
};

function without(
    drafts: ReadonlyMap<string, Environment>,
    environmentId: string,
): ReadonlyMap<string, Environment> {
    return new Map([...drafts].filter(([id]) => id !== environmentId));
}

/**
 * What was typed in each row of the environments dialog and has not reached its file. It is kept
 * by row and not by the one on screen: going to another row and back before the write lands would
 * show the old list, and the next key would write over what was typed.
 */
export function useEnvironmentDrafts(workspaceId: string): EnvironmentDrafts {
    const [drafts, setDrafts] = useState<ReadonlyMap<string, Environment>>(() => new Map());

    return {
        change: (next) => {
            setDrafts((current) => new Map(current).set(next.id, next));
            // Once the file holds it the store says the same, and lets what comes from outside
            // be seen.
            scheduleRowWrite(workspaceId, next, () => {
                setDrafts((current) =>
                    current.get(next.id) === next ? without(current, next.id) : current,
                );
            });
        },
        drop: (environmentId) => {
            setDrafts((current) => without(current, environmentId));
        },
        shownOf: (stored) => {
            if (stored === undefined) {
                return undefined;
            }

            return drafts.get(stored.id) ?? stored;
        },
    };
}
