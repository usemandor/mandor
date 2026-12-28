import { stat } from 'node:fs/promises';
import { join } from 'node:path';

import { run } from '../git/run.js';
import { pathParts } from '../repo/path-parts.js';

/** The id of the text of files on disk, by path; nothing for a path with none. */
export type DiskBlobs = ReadonlyMap<string, string | undefined>;

/** The id git gives the text each file has on disk now; a path with no file there has none. */
export async function currentBlobs(root: string, paths: readonly string[]): Promise<DiskBlobs> {
    const present: string[] = [];

    for (const path of paths) {
        const there = await stat(join(root, path)).then(
            (found) => found.isFile(),
            () => false,
        );

        if (there) {
            present.push(path);
        }
    }

    const blobs = new Map<string, string | undefined>();

    for (const part of pathParts(present)) {
        const ids = (await run(['hash-object', '--', ...part], root)).split('\n');

        part.forEach((path, at) => blobs.set(path, ids[at]));
    }

    return blobs;
}
