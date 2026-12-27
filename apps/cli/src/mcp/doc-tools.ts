import { docFileName, newId } from '@mandor/schema';
import {
    contentHashOf,
    createDoc,
    deleteDoc,
    docFile,
    docRepoPath,
    docTextWith,
    readDoc,
    replaceDoc,
    titleOfDoc,
    unchangedText,
} from '@mandor/store-fs';
// jscpd:ignore-start
// The imports of two tools of one shape: there is no logic in them to share.
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { asRead } from './as-read.js';
import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { findWorkspace } from './served-workspace.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';
import { writtenInRepo } from './written-in-repo.js';
// jscpd:ignore-end

const WORKSPACE = z.string().describe('The workspace, by its name or its id.');
const TITLE = z.string().trim().min(1);
const TEXT = z.string().describe('Markdown, the body of the doc without front matter.');
const TARGET = {
    workspace: WORKSPACE,
    name: z.string().describe('The file of the doc, as list_docs gives it.'),
    expectedHash: z.string().describe('The hash get_doc or the last write answered.'),
};

const CREATE_INPUT = toolArguments({ workspace: WORKSPACE, title: TITLE, text: TEXT });
const UPDATE_INPUT = toolArguments({ ...TARGET, title: TITLE.optional(), text: TEXT.optional() });
const DELETE_INPUT = toolArguments(TARGET);

/** Where a doc is written, and the path git knows its file by. */
function placeOf({ repo, workspace }: FoundWorkspace, name: string) {
    return {
        root: repo.root,
        workspaceId: workspace.id,
        file: docFile(repo.root, workspace.id, name),
        paths: [docRepoPath(repo.root, workspace.id, name)],
    };
}

/** What a write of a doc answers: its file, its title and the hash of what it holds now. */
async function answer(root: string, workspaceId: string, name: string) {
    const text = await readDoc(root, workspaceId, name);

    return { name, title: titleOfDoc(text, name), hash: contentHashOf(text) };
}

async function created(
    context: McpContext,
    { workspace: written, title, text }: z.infer<typeof CREATE_INPUT>,
): Promise<object> {
    const found = await findWorkspace(context, written);
    const name = docFileName(newId());
    const { root, workspaceId, paths } = placeOf(found, name);

    return writtenInRepo({
        repo: found.repo,
        ended: context.ended,
        paths,
        change: () => ({ kind: 'create-doc', name: title }),
        work: async () => {
            await createDoc(root, workspaceId, { name, title });

            const born = await readDoc(root, workspaceId, name);

            await replaceDoc(root, workspaceId, name, docTextWith(born, { body: text }));

            return answer(root, workspaceId, name);
        },
    });
}

async function updated(context: McpContext, input: z.infer<typeof UPDATE_INPUT>): Promise<object> {
    const { name, expectedHash, title, text } = input;
    const found = await findWorkspace(context, input.workspace);
    const { root, workspaceId, file, paths } = placeOf(found, name);

    return writtenInRepo({
        repo: found.repo,
        ended: context.ended,
        paths,
        change: (result: { title: string }) => ({
            kind: text === undefined ? 'rename-doc' : 'update-doc',
            name: result.title,
        }),
        work: async () => {
            await asRead(name, () => unchangedText(file, expectedHash));

            const current = await readDoc(root, workspaceId, name);
            const patch = {
                ...(text === undefined ? {} : { body: text }),
                ...(title === undefined ? {} : { title }),
            };

            await replaceDoc(root, workspaceId, name, docTextWith(current, patch));

            return answer(root, workspaceId, name);
        },
    });
}

async function deleted(
    context: McpContext,
    { workspace: written, name, expectedHash }: z.infer<typeof DELETE_INPUT>,
): Promise<object> {
    const found = await findWorkspace(context, written);
    const { root, workspaceId, file, paths } = placeOf(found, name);

    return writtenInRepo({
        repo: found.repo,
        ended: context.ended,
        paths,
        change: (result: { title: string }) => ({ kind: 'delete-doc', name: result.title }),
        work: async () => {
            await asRead(name, () => unchangedText(file, expectedHash));

            const title = titleOfDoc(await readDoc(root, workspaceId, name), name);

            await deleteDoc(root, workspaceId, name);

            return { deleted: name, title };
        },
    });
}

/** The tools that write the markdown docs of a workspace. */
export function registerDocTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'create_doc',
        {
            title: 'Create a doc',
            description:
                'A markdown page of the workspace, such as a getting started or a guide for who reads the API. A collection, folder or request documents itself with its description.',
            inputSchema: CREATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await created(context, input)),
    );
    server.registerTool(
        'update_doc',
        {
            title: 'Update a doc',
            description: 'Changes only what is sent: the title, the text, or both.',
            inputSchema: UPDATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await updated(context, input)),
    );
    server.registerTool(
        'delete_doc',
        {
            title: 'Delete a doc',
            description: 'Takes a doc away. The origin keeps it in its history.',
            inputSchema: DELETE_INPUT,
            annotations: TOOL_HINTS.remove,
        },
        async (input) => jsonResult(await deleted(context, input)),
    );
}
