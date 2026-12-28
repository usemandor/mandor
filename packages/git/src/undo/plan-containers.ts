import { access } from 'node:fs/promises';
import { join } from 'node:path';

import { blobsAt } from '../history/blobs-at.js';
import type { Returning } from './name-clashes.js';
import { containersOf } from './places-of-path.js';
import type { UndoPlan } from './undo-plan.js';

async function missing(root: string, path: string): Promise<boolean> {
    return access(join(root, path)).then(
        () => false,
        () => true,
    );
}

/**
 * Brings back the workspace, the collection and the folders that left after what comes back now:
 * a thing returns inside what held it. They are taken as the change found them.
 */
export async function planContainers(
    root: string,
    plan: UndoPlan,
    rev: string,
    returning: readonly Returning[],
): Promise<Returning[]> {
    const wanted = new Set(returning.flatMap((back) => containersOf(back.path)));
    const gone: string[] = [];

    for (const path of wanted) {
        const planned = plan.checkout.has(path) || plan.writes.has(path);

        if (!planned && (await missing(root, path))) {
            gone.push(path);
        }
    }

    const blobs = await blobsAt(root, rev, gone);

    for (const path of blobs.keys()) {
        plan.checkout.add(path);
    }

    return [...blobs].map(([path, blob]) => ({ path, blob }));
}
