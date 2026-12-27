import { rm } from 'node:fs/promises';
import { join } from 'node:path';

import { cloneOrigin, GitError, OriginForeignError } from '@mandor/git';
import { createOrigin, LOCAL_ORIGIN_ID, newId } from '@mandor/schema';
import {
    inTurnAcrossProcesses,
    listOrigins,
    originRootBeside,
    rememberOrigin,
    type StoredOrigin,
} from '@mandor/store-fs';

import { APP_LABELS, type AppName } from './app-names.js';
import { userDataOf } from './known-repos.js';
import { NoOriginError } from './no-origin-error.js';
import { originUrlOf } from './origin-url-of.js';

export type OriginAsk = {
    appData: string;
    app: AppName;
    name: string;
    url: string;
    /** Cut by Ctrl+C or a cancelled call: git is ended and nothing is added. */
    signal?: AbortSignal | undefined;
};

/**
 * Adds an origin to the list of an app, the one its window shows, and brings its work down now:
 * the folder is the one the app would use, so the app opens it as its own. git signs in with
 * whatever the person already set up and opens no window. A failure leaves neither the folder
 * nor the entry of the list.
 */
export async function addOrigin(ask: OriginAsk): Promise<StoredOrigin> {
    const url = await originUrlOf(ask.url);
    const userData = userDataOf(ask.appData, ask.app);
    const local = (await listOrigins(userData)).find(({ id }) => id === LOCAL_ORIGIN_ID);

    // The app writes its local origin the first time it opens, and it says where the others go.
    if (local === undefined) {
        throw new NoOriginError();
    }

    // One add at a time, of whatever process: two at once would both find the url new, and both
    // would start the same empty repository.
    return inTurnAcrossProcesses(join(userData, 'add-origin'), () =>
        land(userData, local.root, { ...ask, url }),
    );
}

async function land(userData: string, localRoot: string, ask: OriginAsk): Promise<StoredOrigin> {
    function refuse(listed: readonly StoredOrigin[]): void {
        assertNew(listed, ask);
    }

    refuse(await listOrigins(userData));

    const origin = createOrigin({ id: newId(), name: ask.name, url: ask.url });
    const stored: StoredOrigin = { ...origin, root: originRootBeside(localRoot, origin.id) };

    await cloneOrigin(stored, { url: ask.url, signal: ask.signal }).catch(toldWhy);
    // The app may have added it while git worked: the list is asked again as it is written.
    await rememberOrigin(userData, stored, refuse).catch(async (error: unknown) => {
        await rm(stored.root, { force: true, recursive: true });

        throw error;
    });

    return stored;
}

/** A second entry of the same work, or of the same name, leaves nobody sure which one is meant. */
function assertNew(listed: readonly StoredOrigin[], { app, name, url }: OriginAsk): void {
    const known = listed.find((origin) => origin.url === url);

    if (known !== undefined) {
        throw new Error(
            `That url is already the origin "${known.name}" of Mandor ${APP_LABELS[app]}, so nothing was added: list_workspaces shows its workspaces.`,
        );
    }

    if (listed.some((origin) => origin.name === name)) {
        throw new Error(
            `An origin of Mandor ${APP_LABELS[app]} is already named "${name}", so nothing was added. Give another name.`,
        );
    }
}

/** What git or the copy said, in words the agent can act on. */
function toldWhy(error: unknown): never {
    if (error instanceof OriginForeignError) {
        throw new Error(
            'That address holds content that does not belong to Mandor, so nothing was added. An origin starts from an empty repository or from one Mandor wrote.',
            { cause: error },
        );
    }

    if (error instanceof GitError) {
        throw new Error(
            `git could not bring that origin, so nothing was added: ${error.detail}\nIf the host asks to sign in, the person adds it in the Mandor app, which can open the sign-in.`,
            { cause: error },
        );
    }

    throw error;
}
