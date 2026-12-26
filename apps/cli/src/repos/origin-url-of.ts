import { stat } from 'node:fs/promises';
import { basename, isAbsolute, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { splitOriginUrl } from '@mandor/schema';

/** The url is not repeated: what stands in it is what must not be written anywhere. */
const CARRIES_TOKEN =
    'The url carries a password or a token, so nothing was added. The person adds this origin in the Mandor app, which keeps it in the store of the system; do not send it here.';

const NOT_A_URL =
    'url is not one an origin can have, so nothing was added: give https://, ssh://, user@host:path, file:// or the absolute path of a bare repository folder.';

const NOT_BARE =
    'That folder is a working copy, so it cannot be synchronized: git refuses what is sent into the branch a working copy has checked out. Give a bare repository, or the url of the remote that copy pushes to.';

/**
 * The url an origin is kept under, from what the person handed the agent: a url of git or the
 * folder of a repository on this machine. A folder is named as a `file:` url, the way the app
 * takes it. One that cannot be synchronized is refused here, before anything is written.
 */
export async function originUrlOf(written: string): Promise<string> {
    const trimmed = written.trim();

    if (isAbsolute(trimmed)) {
        return syncable(pathToFileURL(trimmed).toString());
    }

    const { url, token } = split(trimmed);

    if (token !== undefined) {
        throw new Error(CARRIES_TOKEN);
    }

    return syncable(url);
}

function split(url: string): ReturnType<typeof splitOriginUrl> {
    try {
        return splitOriginUrl(url);
    } catch (error) {
        // The reason of the schema quotes the url with whatever could be a secret cut off.
        throw new Error(`${NOT_A_URL} ${String(error)}`, { cause: error });
    }
}

/** A repository of this machine has to be there, and be bare; a remote one is git's to answer. */
async function syncable(url: string): Promise<string> {
    if (!url.startsWith('file:')) {
        return url;
    }

    const folder = fileURLToPath(url);

    if (!(await isFolder(folder))) {
        throw new Error(`There is no folder at "${folder}", so nothing was added.`);
    }

    if (basename(folder) === '.git' || (await isThere(join(folder, '.git')))) {
        throw new Error(NOT_BARE);
    }

    return url;
}

function isFolder(path: string): Promise<boolean> {
    return stat(path).then(
        (found) => found.isDirectory(),
        () => false,
    );
}

function isThere(path: string): Promise<boolean> {
    return stat(path).then(
        () => true,
        () => false,
    );
}
