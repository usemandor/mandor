import { childPath, docFileName, docPlace, newId } from '@mandor/schema';
import {
    contentHashOf,
    createDoc,
    deleteDoc,
    docFile,
    docLevelFile,
    docPlaces,
    docTextWith,
    folderOfDoc,
    moveDocNode,
    readDoc,
    readDocTree,
    replaceDoc,
    repoRelative,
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
import { levelOf, lineFolderOf } from './line-folder-of.js';
import { lineIdOf } from './line-id.js';
import type { McpContext } from './mcp-context.js';
import { docsTitled, sameNameAs } from './same-name.js';
import { findWorkspace } from './served-workspace.js';
import { jsonResult } from './tool-result.js';
import { DOC_LINES } from './tree-lines.js';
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

const CREATE_INPUT = toolArguments({
    workspace: WORKSPACE,
    title: TITLE,
    text: TEXT,
    folder: z
        .string()
        .optional()
        .describe(
            'The folder of docs it is born in, by the id list_docs gives. Without it, the top.',
        ),
    position: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe(
            'Its place among what the folder holds, from 0. Without it, the end of an order.',
        ),
});
const UPDATE_INPUT = toolArguments({ ...TARGET, title: TITLE.optional(), text: TEXT.optional() });
const DELETE_INPUT = toolArguments(TARGET);

/** The paths git knows a change of one doc by: its file and the order of the folder it is in. */
function pathsOf(root: string, workspaceId: string, folder: string, name: string): string[] {
    return [
        ...docPlaces(root, workspaceId, childPath(folder, name)),
        repoRelative(root, docLevelFile(root, workspaceId, folder)),
    ];
}

/** Where a doc that is there is written, and what git is told of it. */
function placeOf({ repo, workspace }: FoundWorkspace, name: string) {
    const folder = folderOfDoc(repo.root, workspace.id, name);

    return {
        root: repo.root,
        workspaceId: workspace.id,
        file: docFile(repo.root, workspace.id, name),
        paths: pathsOf(repo.root, workspace.id, folder, name),
    };
}

/** What a write of a doc answers: its id, file, title and the hash of what it holds now. */
async function answer(root: string, workspaceId: string, name: string) {
    const text = await readDoc(root, workspaceId, name);
    const path = childPath(folderOfDoc(root, workspaceId, name), name);
    const id = lineIdOf(DOC_LINES, workspaceId, path);

    return { id, name, title: titleOfDoc(text, name), hash: contentHashOf(text) };
}

/** Takes a doc just born to the place asked for, among what its folder holds. */
async function placed(
    root: string,
    workspaceId: string,
    { folder, name, position }: { folder: string; name: string; position: number },
): Promise<void> {
    const tree = await readDocTree(root, workspaceId);
    const from = childPath(folder, name);
    const beside = levelOf(tree, folder).filter(({ path }) => path !== from)[position];
    const before = beside === undefined ? null : docPlace(beside.path).key;

    await moveDocNode(root, workspaceId, { from, parent: folder, before });
}

async function created(
    context: McpContext,
    { workspace: written, title, text, folder: into, position }: z.infer<typeof CREATE_INPUT>,
): Promise<object> {
    const found = await findWorkspace(context, written);
    const { root } = found.repo;
    const workspaceId = found.workspace.id;
    const folder = await lineFolderOf(context, DOC_LINES, found, into ?? workspaceId);
    const name = docFileName(newId());

    return writtenInRepo({
        repo: found.repo,
        ended: context.ended,
        paths: pathsOf(root, workspaceId, folder, name),
        change: () => ({ kind: 'create-doc', name: title }),
        work: async () => {
            const twins = await docsTitled(root, workspaceId, { folder, title });

            // The title asked for wins over one the text may open with.
            await createDoc(root, workspaceId, { name, title, folder, body: text });

            if (position !== undefined) {
                await placed(root, workspaceId, { folder, name, position });
            }

            return { ...(await answer(root, workspaceId, name)), ...sameNameAs(twins) };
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
                'A markdown page of the workspace, such as a getting started or a guide for who reads the API. A collection, folder or request documents itself with its description. Docs are read in order, in folders if they have them: folder and position say where it goes.',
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
