import { join } from 'node:path';

import { readHistoryFiles, storedBodiesOf, type StoredBody } from '@mandor/store-fs';

/**
 * What the sends of each workspace keep in the store of bodies, by file name. Held in memory
 * alone: the files are what counts, and a restart reads them again.
 */
const KNOWN = new Map<string, Map<string, StoredBody[]>>();

/** The bodies one file names; none for a file that cannot be read, asked again next time. */
async function readBodies(
    root: string,
    workspaceId: string,
    name: string,
): Promise<[string, StoredBody[]][]> {
    const { entries } = await readHistoryFiles(root, workspaceId, [name]);

    return entries.map((entry) => [name, storedBodiesOf(entry)]);
}

/**
 * Whether the bodies the sends of these files name fit in `budget` bytes, one that several name
 * counting once. Only a file not counted before is opened, and one that is gone stops counting.
 */
export async function bodiesFit(
    root: string,
    workspaceId: string,
    names: readonly string[],
    budget: number,
): Promise<boolean> {
    const key = join(root, workspaceId);
    const known = KNOWN.get(key) ?? new Map<string, StoredBody[]>();
    const unseen = names.filter((name) => !known.has(name));
    const read = await Promise.all(unseen.map((name) => readBodies(root, workspaceId, name)));
    const counted = new Map([...known, ...read.flat()]);
    const current = new Map(
        names.flatMap((name): [string, StoredBody[]][] => {
            const bodies = counted.get(name);

            return bodies === undefined ? [] : [[name, bodies]];
        }),
    );

    KNOWN.set(key, current);

    const weights = new Map([...current.values()].flat().map((body) => [body.ref, body.bytes]));

    return [...weights.values()].reduce((sum, bytes) => sum + bytes, 0) <= budget;
}
