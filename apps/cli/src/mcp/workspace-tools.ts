import { forgetWorkspaceHistory, writtenLevelNames } from '@mandor/runner';
import { type AuthConfig, newId, parseWorkspace, workspaceSchema } from '@mandor/schema';
import {
    createWorkspace,
    deleteWorkspace,
    loadRepo,
    readHashed,
    renameWorkspace,
    repoFile,
    repoRelative,
    unchangedText,
    workspaceDir,
    workspaceFile,
    writeAuth,
    writeDefaultEnvironment,
} from '@mandor/store-fs';
import type { McpServer } from '@modelcontextprotocol/server';
import type { z } from 'zod';

import { APP_LABELS, APP_OF_KIND, KIND_OF_APP } from '../repos/app-names.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { asRead } from './as-read.js';
import { namedEnvironment } from './environment-tools.js';
import type { McpContext } from './mcp-context.js';
import { idsCalled, sameNameAs } from './same-name.js';
import { findWorkspace, originRepo } from './served-workspace.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';
import { validated } from './validated.js';
import { CREATE_INPUT, DELETE_INPUT, UPDATE_INPUT } from './workspace-inputs.js';
import { type Committed, writtenInRepo } from './written-in-repo.js';

/** The workspace file and the hash an update of it asks for. */
function hashedWorkspace(root: string, id: string) {
    return readHashed(workspaceFile(root, id), parseWorkspace);
}

/** The folder of a workspace and the order of workspaces kept in the repo file. */
function workspacePlaces(root: string, id: string): string[] {
    return [repoRelative(root, workspaceDir(root, id)), repoRelative(root, repoFile(root))];
}

async function created(
    context: McpContext,
    { origin, app, name }: z.infer<typeof CREATE_INPUT>,
): Promise<object> {
    const repo = await originRepo(context, origin, app);
    const input = validated(
        workspaceSchema,
        { id: newId(), name, kind: KIND_OF_APP[app] },
        'workspace',
    );

    return writtenInRepo({
        repo,
        ended: context.ended,
        paths: workspacePlaces(repo.root, input.id),
        change: () => ({ kind: 'create-workspace', name: input.name }),
        work: async () => {
            const { workspaces } = await loadRepo(repo.root);
            const twins = idsCalled(workspaces, input.name);

            await createWorkspace(repo.root, input);

            const { hash } = await hashedWorkspace(repo.root, input.id);

            return { id: input.id, hash, name: input.name, app, origin, ...sameNameAs(twins) };
        },
    });
}

type Update = z.infer<typeof UPDATE_INPUT>;

/** The id of the environment a default names, by name or id; null and absent stay themselves. */
async function defaultId(
    found: FoundWorkspace,
    written: string | null | undefined,
): Promise<string | null | undefined> {
    return typeof written === 'string' ? (await namedEnvironment(found, written)).id : written;
}

/** The one commit of an update reads after the widest thing it changed. */
function changeKind({ name, auth }: Update) {
    if (name !== undefined) {
        return 'rename-workspace';
    }

    return auth === undefined ? 'set-default-environment' : 'update-auth';
}

async function writeFields(
    root: string,
    id: string,
    fields: { name?: string; auth?: AuthConfig | null; environment?: string | null },
): Promise<void> {
    const { name, auth, environment } = fields;

    if (name !== undefined) {
        await renameWorkspace(root, id, name);
    }

    if (auth !== undefined) {
        await writeAuth(root, id, auth);
    }

    if (environment !== undefined) {
        await writeDefaultEnvironment(root, id, environment);
    }
}

async function updated(context: McpContext, update: Update): Promise<object & Committed> {
    const found = await findWorkspace(context, update.workspace);
    const { repo, workspace } = found;
    const { id } = workspace;
    const name =
        update.name === undefined
            ? undefined
            : validated(workspaceSchema.shape.name, update.name, 'name');
    const environment = await defaultId(found, update.defaultEnvironment);

    const written = await writtenInRepo({
        repo,
        ended: context.ended,
        paths: [repoRelative(repo.root, workspaceFile(repo.root, id))],
        change: (result: { name: string }) => ({ kind: changeKind(update), name: result.name }),
        work: async () => {
            await asRead(update.workspace, () =>
                unchangedText(workspaceFile(repo.root, id), update.expectedHash),
            );
            await writeFields(repo.root, id, {
                ...(name === undefined ? {} : { name }),
                ...(update.auth === undefined ? {} : { auth: update.auth }),
                ...(environment === undefined ? {} : { environment }),
            });

            const { value, hash } = await hashedWorkspace(repo.root, id);

            return { id, hash, name: value.name };
        },
    });
    const names = await writtenLevelNames({ root: repo.root, workspaceId: id, path: null });

    return { ...written, ...names };
}

async function deleted(
    context: McpContext,
    { workspace: written, confirmName }: z.infer<typeof DELETE_INPUT>,
): Promise<object> {
    const { repo, workspace } = await findWorkspace(context, written);
    const { id, name, kind } = workspace;

    if (confirmName !== name) {
        throw new Error(
            `confirmName must be "${name}", the name of the workspace: deleting it takes everything it holds in Mandor ${APP_LABELS[APP_OF_KIND[kind]]}.`,
        );
    }

    context.ended.throwIfAborted();
    // As the app does: the history of its sends goes first, while it still says what was its. It
    // takes the turn of the repo by itself, so it goes before the write that holds it.
    await forgetWorkspaceHistory(repo.root, id);

    return writtenInRepo({
        repo,
        ended: context.ended,
        paths: workspacePlaces(repo.root, id),
        change: () => ({ kind: 'delete-workspace', name }),
        work: async () => {
            await deleteWorkspace(repo.root, id);

            return { deleted: id, name };
        },
    });
}

/** The tools that make, change and take away a workspace. */
export function registerWorkspaceTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'create_workspace',
        {
            title: 'Create a workspace',
            description:
                'A new empty workspace in an origin of one app. Everything else — environments, collections, docs — goes inside one.',
            inputSchema: CREATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await created(context, input)),
    );
    server.registerTool(
        'update_workspace',
        {
            title: 'Update a workspace',
            description:
                'Changes only the fields sent: name, the auth everything in it inherits, the environment it opens on.',
            inputSchema: UPDATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await updated(context, input)),
    );
    server.registerTool(
        'delete_workspace',
        {
            title: 'Delete a workspace',
            description:
                'Takes a workspace away with everything it holds. The origin keeps it in its history.',
            inputSchema: DELETE_INPUT,
            annotations: TOOL_HINTS.remove,
        },
        async (input) => jsonResult(await deleted(context, input)),
    );
}
