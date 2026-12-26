import type { ListedDoc, Result } from '@mandor/ipc';

import { bridge, createLatestWorkspaceRead } from '@mandor/shell';

import { docsStore } from '../docs-store.js';

/** The docs on screen are the ones of the open workspace, as they were asked for last. */
const ask = createLatestWorkspaceRead();

/** Lists the docs of the open workspace, replacing whatever the previous one left behind. */
export async function loadDocs(workspaceId: string): Promise<Result<ListedDoc[]>> {
    const latest = ask(workspaceId);
    const result = await bridge.doc.list({ workspaceId });

    if (result.ok && latest()) {
        docsStore.getState().setDocs(result.value);
    }

    return result;
}
