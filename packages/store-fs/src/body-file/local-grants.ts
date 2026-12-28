import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { z } from 'zod';

import { atomicWrite } from '../disk/atomic-write.js';
import { inTurn } from '../disk/in-turn.js';
import { isMissing } from '../disk/is-missing.js';
import { mandorDir } from '../repo/repo-path.js';

/**
 * The files each person chose on this machine for the file fields of their requests. A request
 * only says an id for the field; which file it is stays here, in the folder that never leaves the
 * machine, and is answered only to the request it was chosen in. A request that arrives by
 * synchronization with the id of another finds nothing under its own path.
 */
const grantSchema = z.object({
    workspaceId: z.string(),
    /** The request it was chosen in; `null` while that request is saved nowhere. */
    itemPath: z.string().nullable(),
    id: z.string(),
    path: z.string(),
});

export type LocalFileGrant = z.infer<typeof grantSchema>;

/** A request of a workspace, as what a file was chosen for. */
export type GrantPlace = Pick<LocalFileGrant, 'workspaceId' | 'itemPath'>;

function grantsFile(root: string): string {
    return join(mandorDir(root), 'local-files.json');
}

/** A list nobody can read is an empty one: the person chooses the file again. */
async function readGrants(root: string): Promise<LocalFileGrant[]> {
    try {
        const written: unknown = JSON.parse(await readFile(grantsFile(root), 'utf8'));
        const read = z.array(grantSchema).safeParse(written);

        return read.success ? read.data : [];
    } catch (error) {
        if (isMissing(error) || error instanceof SyntaxError) {
            return [];
        }

        throw error;
    }
}

type Change = (grants: LocalFileGrant[]) => LocalFileGrant[];

function changeGrants(root: string, change: Change): Promise<void> {
    const file = grantsFile(root);

    return inTurn(file, async () => {
        const before = await readGrants(root);
        const after = change(before);

        if (JSON.stringify(after) === JSON.stringify(before)) {
            return;
        }

        await mkdir(mandorDir(root), { recursive: true });
        await atomicWrite(file, `${JSON.stringify(after)}\n`);
    });
}

/** Whether a grant is the one of the field `id` of the request at `place`. */
function isOf(grant: LocalFileGrant, place: GrantPlace, id: string): boolean {
    return (
        grant.id === id &&
        grant.workspaceId === place.workspaceId &&
        grant.itemPath === place.itemPath
    );
}

/** The file chosen for a field takes the place of the one chosen for it before. */
export function grantLocalFile(root: string, grant: LocalFileGrant): Promise<void> {
    return changeGrants(root, (grants) => [
        ...grants.filter((held) => !isOf(held, grant, grant.id)),
        grant,
    ]);
}

export function forgetLocalFile(root: string, place: GrantPlace, id: string): Promise<void> {
    return changeGrants(root, (grants) => grants.filter((grant) => !isOf(grant, place, id)));
}

/** Where the file of an id is, for the request that asks; `null` when it has none here. */
export async function localFileSource(
    root: string,
    place: GrantPlace,
    id: string,
): Promise<string | null> {
    const grants = await readGrants(root);
    const found = grants.find((grant) => isOf(grant, place, id));

    return found?.path ?? null;
}

/** Where `path` is once `from` became `to`: itself, or what hung under it. */
function rekeyed(path: string, from: string, to: string): string {
    if (path === from) {
        return to;
    }

    return path.startsWith(`${from}/`) ? `${to}${path.slice(from.length)}` : path;
}

/** A request or a folder that moved on this machine keeps the files chosen in it. */
export function moveLocalGrants(
    root: string,
    workspaceId: string,
    from: string,
    to: string,
): Promise<void> {
    return changeGrants(root, (grants) =>
        grants.map((grant) =>
            grant.workspaceId === workspaceId && grant.itemPath !== null
                ? { ...grant, itemPath: rekeyed(grant.itemPath, from, to) }
                : grant,
        ),
    );
}

/**
 * The files chosen in a request before it was saved become those of where it was saved: the ones
 * whose id is in the text the file of the request was written with.
 */
export function adoptDraftGrants(root: string, place: GrantPlace, written: string): Promise<void> {
    return changeGrants(root, (grants) =>
        grants.map((grant) =>
            grant.workspaceId === place.workspaceId &&
            grant.itemPath === null &&
            written.includes(grant.id)
                ? { ...grant, itemPath: place.itemPath }
                : grant,
        ),
    );
}

export function dropWorkspaceGrants(root: string, workspaceId: string): Promise<void> {
    return changeGrants(root, (grants) =>
        grants.filter((grant) => grant.workspaceId !== workspaceId),
    );
}
