import {
    type ComponentKind,
    componentFile,
    deleteComponent,
    folderOfComponent,
    responseUses,
    unchangedText,
} from '@mandor/store-fs';

import { asRead } from './as-read.js';
import { assertThere, componentPaths } from './component-lookup.js';
import type { McpContext } from './mcp-context.js';
import { listedUses, type ToldUse, toldUses, usedBy } from './model-uses-told.js';
import { findWorkspace } from './served-workspace.js';
import { committedWrite, inRepoTurns } from './written-in-repo.js';

export type ComponentTarget = {
    workspace: string;
    name: string;
    expectedHash: string;
    allUses?: boolean | undefined;
};

/** Where each kind is called from. */
export const USED_BY: Record<
    ComponentKind,
    (root: string, workspaceId: string, name: string) => Promise<ToldUse[]>
> = {
    model: usedBy,
    response: async (root, workspaceId, name) =>
        toldUses(workspaceId, await responseUses(root, workspaceId, name)),
};

/** Deletes a model or shared response, used or not, and says where it was called from. */
export async function deletedComponent(
    context: McpContext,
    kind: ComponentKind,
    ask: ComponentTarget,
): Promise<object> {
    const found = await findWorkspace(context, ask.workspace);
    const { root } = found.repo;
    const workspaceId = found.workspace.id;
    const { name, expectedHash } = ask;
    const component = { kind, name };

    return inRepoTurns(context.ended, [root], async () => {
        await assertThere(found, component);

        const folder = folderOfComponent(root, workspaceId, component);

        return committedWrite({
            repo: found.repo,
            paths: componentPaths(root, workspaceId, component, folder),
            change: () => ({ kind: `delete-${kind}`, name }),
            work: async () => {
                await asRead(name, () =>
                    unchangedText(componentFile(root, workspaceId, component), expectedHash),
                );

                const uses = await USED_BY[kind](root, workspaceId, name);

                await deleteComponent(root, workspaceId, component, folder);

                return { deleted: name, ...listedUses('usedBy', uses, ask.allUses) };
            },
        });
    });
}
