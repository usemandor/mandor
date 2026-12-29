import { type ChangedEntity, modelFileName, responseFileName } from '@mandor/schema';
import { globalsFile } from '@mandor/store-fs';

import { logHistory } from '../history/log-history.js';
import { literally } from '../repo/literally.js';

/** A thing the window deletes and can ask to have back; `repo` is all an emptying took. */
export type DeletedThing = Extract<
    ChangedEntity,
    {
        area:
            | 'repo'
            | 'workspace'
            | 'collections'
            | 'doc'
            | 'model'
            | 'response'
            | 'environment'
            | 'connection';
    }
>;

type Spot<Area extends DeletedThing['area']> = Extract<DeletedThing, { area: Area }>;

/**
 * A name inside a pattern that reads it as itself. A class holds each sign a pattern takes, for a
 * backslash before one is read as a folder where git runs on Windows.
 */
function inPattern(name: string): string {
    return name.replace(/[[\]*?]/gu, '[$&]');
}

/** Where the files of each thing can be: a request, a folder and a collection share a path. */
const PATHSPECS: { [Area in DeletedThing['area']]: (thing: Spot<Area>) => string[] } = {
    // An origin with no workspace left may still be emptied of its globals.
    repo: () => [':(glob)workspaces/*/workspace.yaml', literally(globalsFile(''))],
    workspace: ({ workspaceId }) => [literally(`workspaces/${workspaceId}/workspace.yaml`)],
    collections: ({ workspaceId, path }) => {
        const base = `workspaces/${workspaceId}/collections/${path}`;

        return [`${base}.yaml`, `${base}/collection.yaml`, `${base}/folder.yaml`].map(literally);
    },
    // A doc is told by its name in whichever folder holds it.
    doc: ({ workspaceId, name }) => {
        const docs = `:(glob)workspaces/${inPattern(workspaceId)}/docs/**/${inPattern(name)}`;

        return [docs, `${docs}/folder.yaml`];
    },
    // A model and a folder of models are each told by name, whichever folder holds them.
    model: ({ workspaceId, name }) => {
        const models = `:(glob)workspaces/${inPattern(workspaceId)}/models/**/`;

        return [
            `${models}${inPattern(modelFileName(name))}`,
            `${models}${inPattern(name)}/folder.yaml`,
        ];
    },
    response: ({ workspaceId, name }) => [
        `:(glob)workspaces/${inPattern(workspaceId)}/models/**/${inPattern(responseFileName(name))}`,
    ],
    environment: ({ workspaceId, id }) => [
        literally(`workspaces/${workspaceId}/environments/${id}.yaml`),
    ],
    connection: ({ workspaceId, id }) => [
        literally(`workspaces/${workspaceId}/connections/${id}.yaml`),
    ],
};

function pathspecsOf<Area extends DeletedThing['area']>(area: Area, thing: Spot<Area>): string[] {
    return PATHSPECS[area](thing);
}

/** The changes that deleted `things` last, each with the files of them it deleted. */
export async function deletionsOf(
    root: string,
    things: readonly DeletedThing[],
): Promise<Map<string, string[]>> {
    const deletions = new Map<string, string[]>();

    for (const thing of things) {
        const paths = pathspecsOf(thing.area, thing);
        const [entry] = await logHistory(root, ['--max-count=1', '--diff-filter=D'], paths);

        if (entry !== undefined) {
            const found = entry.files.map((file) => file.path);

            deletions.set(entry.id, [...(deletions.get(entry.id) ?? []), ...found]);
        }
    }

    return deletions;
}
