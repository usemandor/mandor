import { stat } from 'node:fs/promises';
import { basename, resolve, sep } from 'node:path';

import type { ChosenFile } from '@mandor/ipc';
import { localFileSource, type GrantPlace } from '@mandor/store-fs';

function isFile(path: string): Promise<boolean> {
    return stat(path).then(
        (found) => found.isFile(),
        () => false,
    );
}

/** A path with a variable is only known when it is sent; one that leaves the repo is never there. */
async function hasPath(root: string, path: string): Promise<boolean> {
    if (path.includes('{{')) {
        return true;
    }

    const file = resolve(root, path);

    return file.startsWith(`${resolve(root)}${sep}`) && isFile(file);
}

/** The file chosen for the id of a field, and whether it is still where it was. */
async function chosenFor(root: string, place: GrantPlace, id: string) {
    const source = await localFileSource(root, place, id);

    return source === null ? null : { id, name: basename(source), here: await isFile(source) };
}

/**
 * What this machine has of the files a request names: the ones chosen for its ids, and which of
 * those, and of the paths an older workspace wrote, are not where they were.
 */
export async function heldFiles(
    root: string,
    place: GrantPlace,
    { ids, paths }: { ids: readonly string[]; paths: readonly string[] },
): Promise<{ chosen: ChosenFile[]; absent: string[] }> {
    const found = await Promise.all(ids.map((id) => chosenFor(root, place, id)));
    const chosen = found.filter((file) => file !== null);
    const here = await Promise.all(paths.map((path) => hasPath(root, path)));

    return {
        chosen: chosen.map(({ id, name }) => ({ id, name })),
        absent: [
            ...chosen.filter((file) => !file.here).map((file) => file.id),
            ...paths.filter((_path, at) => here[at] === false),
        ],
    };
}
