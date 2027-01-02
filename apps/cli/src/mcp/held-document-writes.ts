import type { RepoChange } from '@mandor/git';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { assertStillRead } from './as-read.js';
import type { McpContext } from './mcp-context.js';
import { findWorkspace } from './served-workspace.js';
import { writtenInRepo } from './written-in-repo.js';

/** How a document a workspace keeps is added and changed by its tool. */
export type HeldWrites<Input> = {
    added: (context: McpContext, found: FoundWorkspace, input: Input) => Promise<object>;
    changed: (
        context: McpContext,
        found: FoundWorkspace,
        input: Input & { id: string },
    ) => Promise<object>;
};

/** A save: without an id a new document is kept, with one that document changes. */
export async function savedDocument<Input extends { workspace: string; id?: string | undefined }>(
    context: McpContext,
    input: Input,
    { added, changed }: HeldWrites<Input>,
): Promise<object> {
    const found = await findWorkspace(context, input.workspace);
    const { id } = input;

    return id === undefined
        ? added(context, found, input)
        : changed(context, found, { ...input, id });
}

/** What a delete asks of the kind of document it takes away. */
export type HeldDocument = {
    change: Extract<RepoChange['kind'], `delete-${string}`>;
    /** The entry of one that is there; it throws for an id the workspace does not have. */
    entry: (found: FoundWorkspace, id: string) => Promise<{ id: string; name: string }>;
    paths: (found: FoundWorkspace, id: string) => string[];
    hash: (found: FoundWorkspace, id: string) => Promise<string>;
    remove: (root: string, workspaceId: string, id: string) => Promise<void>;
};

/** Takes a document out of its workspace, only while it still says what the agent read. */
export async function deletedDocument(
    context: McpContext,
    input: { workspace: string; id: string; expectedHash: string },
    held: HeldDocument,
): Promise<object> {
    const found = await findWorkspace(context, input.workspace);
    const { repo, workspace } = found;
    const { id, name } = await held.entry(found, input.id);

    return writtenInRepo({
        repo,
        ended: context.ended,
        paths: held.paths(found, id),
        change: () => ({ kind: held.change, name }),
        work: async () => {
            assertStillRead(id, { now: await held.hash(found, id), read: input.expectedHash });
            await held.remove(repo.root, workspace.id, id);

            return { deleted: id, name };
        },
    });
}
