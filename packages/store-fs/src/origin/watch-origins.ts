import { watch } from 'node:fs';

import { batchPaths } from '../disk/batch-paths.js';
import { watcherOrNone, type Blind } from '../disk/watcher-or-none.js';
import { listOrigins, ORIGINS_FILE } from './origins.js';
import type { StoredOrigin } from './stored-origin.js';

/** One write of the list fires several events. This window turns them into one reading. */
const WINDOW_MS = 50;

export type OriginsWatcher = {
    dispose: () => void;
};

/**
 * What of the list a window shows: which origins there are, what each is called and where it is.
 * The order is left out: it moves with every switch, and is no news to whoever made it.
 */
export function originsShape(origins: readonly StoredOrigin[]): string {
    return JSON.stringify(
        origins.map(({ id, name, url }) => JSON.stringify([id, name, url])).toSorted(),
    );
}

/**
 * Watches the list of origins for what another process writes in it, as an agent that adds one,
 * and tells when an origin came, went, was renamed or moved. A list that cannot be read for a
 * moment tells nothing: the next write of it does.
 */
export function watchOrigins(
    userDataDir: string,
    onChange: () => void,
    onBlind: Blind = () => undefined,
): OriginsWatcher {
    let disposed = false;
    let known = shapeNow(userDataDir, '');
    const batch = batchPaths(WINDOW_MS, () => {
        // One reading after the other: two of them would tell the same change twice.
        known = known.then(async (before) => {
            const now = await shapeNow(userDataDir, before);

            if (now !== before && !disposed) {
                onChange();
            }

            return now;
        });
    });
    const watcher = watcherOrNone(() => watch(userDataDir, { encoding: 'utf8' }), onBlind);

    watcher?.on('change', (_event, filename) => {
        if (filename === ORIGINS_FILE) {
            batch.add(ORIGINS_FILE, false);
        }
    });
    watcher?.on('error', (error) => {
        watcher.close();
        onBlind(error);
    });

    return {
        dispose: () => {
            disposed = true;
            watcher?.close();
            batch.dispose();
        },
    };
}

function shapeNow(userDataDir: string, before: string): Promise<string> {
    return listOrigins(userDataDir).then(originsShape, () => before);
}
