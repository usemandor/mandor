import { type Connection, parseConnection, type Variable } from '@mandor/schema';
import {
    connectionFile,
    listConnections,
    listDocs,
    listEnvironments,
    readDoc,
    readHashed,
} from '@mandor/store-fs';
import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { APP_OF_KIND } from '../repos/app-names.js';
import { unreadableField, unreadableFiles } from '../repos/unreadable-files.js';
import { type McpContext, servedWorkspaces } from './mcp-context.js';
import { nodeIdOf } from './node-place.js';
import { findWorkspace } from './served-workspace.js';
import { jsonResult } from './tool-result.js';
import { assertApp } from './workspace-app.js';
import { TOOL_HINTS } from './tool-hints.js';

/** Every read: nothing changes, and nothing leaves the machine. */
const WORKSPACE = z.string().describe('The workspace, by its name or its id.');

const IN_WORKSPACE = z.object({ workspace: WORKSPACE });

/**
 * A variable as an agent may see it. The value of a secret lives on the machine of each person
 * and never in the repo; a file edited by hand could still hold one, and it is never handed out.
 */
function listedVariable({ name, value, enabled, secret }: Variable): object {
    return secret ? { name, secret, enabled } : { name, value, enabled };
}

async function workspaces(context: McpContext): Promise<CallToolResult> {
    const found = await servedWorkspaces(context);

    return jsonResult({
        workspaces: found.map(({ workspace, repo }) => ({
            id: workspace.id,
            name: workspace.name,
            app: APP_OF_KIND[workspace.kind],
            origin: repo.origin,
        })),
    });
}

async function environments(context: McpContext, written: string): Promise<CallToolResult> {
    const { repo, workspace } = await findWorkspace(context, written);
    const listed = await listEnvironments(repo.root, workspace.id);

    return jsonResult({
        environments: listed.environments.map(({ id, name, variables }) => ({
            id,
            name,
            variables: variables.map(listedVariable),
        })),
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

    return jsonResult({ docs: await listDocs(repo.root, workspace.id) });
}

async function doc(context: McpContext, written: string, name: string): Promise<CallToolResult> {
    const { repo, workspace } = await findWorkspace(context, written);

    return jsonResult({ name, text: await readDoc(repo.root, workspace.id, name) });
}

/** The tools that read what a workspace holds beside its collections. */
export function registerWorkspaceReadTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'list_workspaces',
        {
            title: 'List workspaces',
            description:
                'The workspaces of Mandor on this machine: id, name, app (request: HTTP and GraphQL requests; realtime: WebSocket and Socket.IO messages and connections) and origin.',
            inputSchema: z.object({}),
            annotations: TOOL_HINTS.read,
        },
        () => workspaces(context),
    );
    server.registerTool(
        'list_environments',
        {
            title: 'List environments',
            description:
                'The environments of a workspace and their variables, which {{name}} in a url, header or body resolves against. A secret variable shows its name and secret: true, never a value.',
            inputSchema: IN_WORKSPACE,
            annotations: TOOL_HINTS.read,
        },
        ({ workspace }) => environments(context, workspace),
    );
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
    server.registerTool(
        'list_docs',
        {
            title: 'List docs',
            description: 'The markdown docs of a workspace: the name get_doc takes, and the title.',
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
                'The markdown text of one doc of a workspace, by the name list_docs gives.',
            inputSchema: z.object({ workspace: WORKSPACE, name: z.string() }),
            annotations: TOOL_HINTS.read,
        },
        ({ workspace, name }) => doc(context, workspace, name),
    );
}
