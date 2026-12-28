import {
    type FolderSettings,
    folderSettingsSchema,
    ownScriptsOrNothing,
    parseFolderSettings,
} from '@mandor/schema';
import {
    absentWhenEmpty,
    contentHashOf,
    nodePlaces,
    orderFile,
    readFolderSettings,
    readHashed,
    readTextOrNull,
    writeFolderSettings,
} from '@mandor/store-fs';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { APP_OF_KIND } from '../repos/app-names.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { assertStillRead } from './as-read.js';
import { UPDATE_FOLDER_INPUT } from './folder-inputs.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { assertGroup, findNode, type NodePlace } from './node-place.js';
import { jsonResult } from './tool-result.js';
import { FIELDS_DESCRIPTION, pickedFields } from './picked-fields.js';
import { TOOL_HINTS } from './tool-hints.js';
import { validated } from './validated.js';
import { type Committed, writtenInRepo } from './written-in-repo.js';

type Held = { settings: FolderSettings; hash: string };

/** Where the file of a group is: a group just made has no id of its own to hand out yet. */
type GroupFile = Pick<NodePlace, 'found' | 'path'>;

/** What an agent reads of a folder: the order and the import mark are not its to write. */
const FOLDER_READ = folderSettingsSchema.omit({ order: true, importOrigin: true });

/** What only Request sends from a collection: a folder of Realtime holds no requests. */
const REQUEST_ONLY = ['auth', 'headers', 'scripts', 'responses'] as const;

/**
 * The settings of a collection or folder and the hash of its file. A file nobody can read is
 * refused, never answered as an empty one; a group with no file says what an empty one would.
 */
export async function heldSettings({ found, path }: GroupFile): Promise<Held> {
    const { repo, workspace } = found;
    const file = orderFile(repo.root, workspace.id, path);

    if ((await readTextOrNull(file)) === null) {
        const settings = await readFolderSettings(repo.root, workspace.id, path);

        return { settings, hash: contentHashOf('') };
    }

    const { value, hash } = await readHashed(file, parseFolderSettings);

    return { settings: value, hash };
}

const FOLDER_INPUT = toolArguments({
    id: z.string().describe('The id list_items gives.'),
    fields: z.array(z.string()).optional().describe(FIELDS_DESCRIPTION),
});

async function folderRead(
    context: McpContext,
    { id, fields }: z.infer<typeof FOLDER_INPUT>,
): Promise<object> {
    const place = await findNode(context, id);

    await assertGroup(place);

    const { settings, hash } = await heldSettings(place);
    const folder = pickedFields(
        FOLDER_READ.parse(settings),
        fields,
        Object.keys(FOLDER_READ.shape),
    );

    return { id: place.id, hash, folder };
}

/** Refuses a setting of Request on a collection of Realtime, saying what one of its own holds. */
function assertSettingsOfApp(found: FoundWorkspace, patch: object): void {
    const foreign = REQUEST_ONLY.filter((key) => Object.hasOwn(patch, key));

    if (APP_OF_KIND[found.workspace.kind] === 'realtime' && foreign.length > 0) {
        throw new Error(
            `"${found.workspace.name}" is a workspace of Mandor Realtime: a collection there keeps a name, a description and variables, not ${foreign.join(', ')}. Auth, headers and scripts go on a connection.`,
        );
    }
}

/** The keys a patch writes, each empty one as `undefined`, which takes it out of the file. */
function writtenKeys(patch: Record<string, unknown>): Partial<FolderSettings> {
    const keys = absentWhenEmpty(patch as Parameters<typeof absentWhenEmpty>[0]);

    return keys.scripts === undefined
        ? keys
        : { ...keys, scripts: ownScriptsOrNothing(keys.scripts) };
}

/** The keys a new collection or folder writes, checked whole before anything is made. */
export function newSettings(
    found: FoundWorkspace,
    name: string,
    sent: Record<string, unknown>,
): Partial<FolderSettings> {
    assertSettingsOfApp(found, sent);

    const keys = writtenKeys(sent);

    validated(folderSettingsSchema, { name, ...keys }, 'folder');

    return keys;
}

/** The hash the next update of a collection or folder hands back. */
export async function heldHash(place: GroupFile): Promise<string> {
    return (await heldSettings(place)).hash;
}

type Update = z.infer<typeof UPDATE_FOLDER_INPUT>;

async function folderUpdated(
    context: McpContext,
    { id, expectedHash, ...patch }: Update,
): Promise<{ id: string; hash: string } & Committed> {
    const place = await findNode(context, id);
    const { repo, workspace } = place.found;
    const renamedOnly = Object.keys(patch).join() === 'name';

    assertSettingsOfApp(place.found, patch);

    return writtenInRepo({
        repo,
        ended: context.ended,
        paths: nodePlaces(repo.root, workspace.id, place.path),
        change: ({ name }) => ({ kind: renamedOnly ? 'rename-folder' : 'update-folder', name }),
        work: async () => {
            await assertGroup(place);

            const before = await heldSettings(place);
            const keys = writtenKeys(patch);

            assertStillRead(id, { now: before.hash, read: expectedHash });

            const { name } = validated(
                folderSettingsSchema,
                { ...before.settings, ...keys },
                'folder',
            );

            await writeFolderSettings(repo.root, workspace.id, place.path, keys);

            return { id: place.id, hash: (await heldSettings(place)).hash, name };
        },
    });
}

/** The tools that read and write what a collection or folder says about itself. */
export function registerFolderSettingsTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'get_folder',
        {
            title: 'Read a collection or folder',
            description:
                'Its name, description, variables, auth, headers, scripts and the responses every request below it may get, with the hash update_folder and save_example ask for.',
            inputSchema: FOLDER_INPUT,
            annotations: TOOL_HINTS.read,
        },
        async (input) => jsonResult(await folderRead(context, input)),
    );
    server.registerTool(
        'update_folder',
        {
            title: 'Update a collection or folder',
            description:
                'Changes only the fields sent: name, description (its documentation, in markdown), variables, auth, headers, scripts. A collection is a folder here.',
            inputSchema: UPDATE_FOLDER_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await folderUpdated(context, input)),
    );
}
