import {
    type Connection,
    parseConnection,
    parseEnvironment,
    parseWorkspace,
    type Variable,
} from '@mandor/schema';
import {
    connectionFile,
    contentHashOf,
    environmentFile,
    listConnections,
    listDocs,
    listEnvironments,
    readDoc,
    readHashed,
    titleOfDoc,
    workspaceFile,
} from '@mandor/store-fs';
import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { APP_OF_KIND } from '../repos/app-names.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { unreadableField, unreadableFiles } from '../repos/unreadable-files.js';
import { toolArguments } from './input-schema.js';
import { type McpContext, servedWorkspaces } from './mcp-context.js';
import { nodeIdOf } from './node-place.js';
import { findWorkspace } from './served-workspace.js';
import { offers } from './app-tools.js';
import { jsonResult } from './tool-result.js';
import { assertApp } from './workspace-app.js';
import { TOOL_HINTS } from './tool-hints.js';

/** Every read: nothing changes, and nothing leaves the machine. */
const WORKSPACE = z.string().describe('The workspace, by its name or its id.');

const IN_WORKSPACE = toolArguments({ workspace: WORKSPACE });

/**
 * A variable as an agent may see it. The value of a secret lives on the machine of each person
 * and never in the repo; a file edited by hand could still hold one, and it is never handed out.
 */
export function listedVariable({ name, value, enabled, secret }: Variable): object {
    return secret ? { name, secret, enabled } : { name, value, enabled };
}

/** A workspace as an agent sees it, with the hash update_workspace asks for. */
async function listedWorkspace({ workspace, repo }: FoundWorkspace): Promise<object> {
    const { id, name, kind } = workspace;
    const file = workspaceFile(repo.root, id);
    const { value, hash } = await readHashed(file, parseWorkspace);
    const { auth, defaultEnvironment } = value;

    return {
        id,
        hash,
        name,
        app: APP_OF_KIND[kind],
        origin: repo.origin,
        ...(auth === undefined ? {} : { auth }),
        ...(defaultEnvironment === undefined ? {} : { defaultEnvironment }),
    };
}

async function workspaces(context: McpContext): Promise<CallToolResult> {
    const found = await servedWorkspaces(context);

    return jsonResult({ workspaces: await Promise.all(found.map(listedWorkspace)) });
}

async function environments(context: McpContext, written: string): Promise<CallToolResult> {
    const { repo, workspace } = await findWorkspace(context, written);
    const listed = await listEnvironments(repo.root, workspace.id);

    const environments = await Promise.all(
        listed.environments.map(async ({ id, name, variables }) => {
            const file = environmentFile(repo.root, workspace.id, id);
            const { hash } = await readHashed(file, parseEnvironment);

            return { id, hash, name, variables: variables.map(listedVariable) };
        }),
    );

    return jsonResult({
        environments,
        ...unreadableField(unreadableFiles(repo.root, listed.warnings)),
    });
}

async function connections(context: McpContext, written: string): Promise<CallToolResult> {
    const found = await findWorkspace(context, written);
    const { repo, workspace } = found;

    assertApp(found, 'realtime');

    const listed = await listConnections(repo.root, workspace.id);
    const hashed = await Promise.all(
        listed.connections.map(({ id }: Connection) =>
            readHashed(connectionFile(repo.root, workspace.id, id), parseConnection),
        ),
    );

    return jsonResult({
        connections: hashed.map(({ value, hash }) => ({
            id: nodeIdOf(workspace.id, value.id),
            hash,
            connection: value,
        })),
        ...unreadableField(unreadableFiles(repo.root, listed.warnings)),
    });
}

async function docs(context: McpContext, written: string): Promise<CallToolResult> {
    const { repo, workspace } = await findWorkspace(context, written);

    const listed = await listDocs(repo.root, workspace.id);
    const hashed = await Promise.all(
        listed.map(async (entry) => ({
            ...entry,
            ...(await docHash(repo.root, workspace.id, entry.name)),
        })),
    );

    return jsonResult({ docs: hashed });
}

/** The hash a write of a doc asks for; a doc that cannot be read has none, and stays listed. */
async function docHash(
    root: string,
    workspaceId: string,
    name: string,
): Promise<{ hash?: string }> {
    try {
        return { hash: contentHashOf(await readDoc(root, workspaceId, name)) };
    } catch {
        return {};
    }
}

async function doc(context: McpContext, written: string, name: string): Promise<CallToolResult> {
    const { repo, workspace } = await findWorkspace(context, written);
    const names = (await listDocs(repo.root, workspace.id)).map((each) => each.name);

    if (!names.includes(name)) {
        const there = names.length === 0 ? 'It has no docs.' : `Its docs are: ${names.join(', ')}.`;

        throw new Error(`There is no doc named "${name}" in this workspace. ${there}`);
    }

    const text = await readDoc(repo.root, workspace.id, name);

    return jsonResult({ name, title: titleOfDoc(text, name), hash: contentHashOf(text), text });
}

/** The tools that read what a workspace holds beside its collections. */
export function registerWorkspaceReadTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'list_workspaces',
        {
            title: 'List workspaces',
            description:
                'The workspaces of Mandor on this machine: id, name, app (request: HTTP and GraphQL requests; realtime: WebSocket and Socket.IO messages and connections), origin, auth, default environment and the hash update_workspace asks for.',
            inputSchema: toolArguments({}),
            annotations: TOOL_HINTS.read,
        },
        () => workspaces(context),
    );
    server.registerTool(
        'list_environments',
        {
            title: 'List environments',
            description:
                'The environments of a workspace and their variables, which {{name}} in a url, header or body resolves against, with the hash update_environment asks for. A secret variable shows its name and secret: true, never a value.',
            inputSchema: IN_WORKSPACE,
            annotations: TOOL_HINTS.read,
        },
        ({ workspace }) => environments(context, workspace),
    );

    if (offers(context, 'realtime')) {
        server.registerTool(
            'list_connections',
            {
                title: 'List connections',
                description:
                    'The connections of a Realtime workspace, each with its id and the hash update_connection and delete_items ask for.',
                inputSchema: IN_WORKSPACE,
                annotations: TOOL_HINTS.read,
            },
            ({ workspace }) => connections(context, workspace),
        );
    }

    server.registerTool(
        'list_docs',
        {
            title: 'List docs',
            description:
                'The markdown docs of a workspace: the name get_doc takes, the title and the hash update_doc asks for.',
            inputSchema: IN_WORKSPACE,
            annotations: TOOL_HINTS.read,
        },
        ({ workspace }) => docs(context, workspace),
    );
    server.registerTool(
        'get_doc',
        {
            title: 'Read a doc',
            description:
                'The markdown text of one doc of a workspace, by the name list_docs gives, with its title and hash.',
            inputSchema: toolArguments({ workspace: WORKSPACE, name: z.string() }),
            annotations: TOOL_HINTS.read,
        },
        ({ workspace, name }) => doc(context, workspace, name),
    );
}
