import { bridge, originName, shellStore } from '@mandor/shell';

import { docsStore } from '../docs-store.js';

import { docResource } from './doc-resource.js';
import { loadDocs } from './load-docs.js';
import { cancelDocWrite, holdDocWrite } from './pending-doc-write.js';

/**
 * Deletes one doc. Its tabs stay open, marked as looking at nothing, the way a deleted entry of
 * the collections leaves them. A refusal leaves the file, its tabs and the list as they were.
 *
 * What was still to be written goes with it: a write that landed after would put the file back. A
 * refused deletion takes it back.
 */
export async function deleteDoc(workspaceId: string, name: string): Promise<void> {
    const resource = docResource(originName(), workspaceId, name);
    const takeBack = holdDocWrite(resource);
    const result = await bridge.doc.delete({ workspaceId, name });

    if (!result.ok) {
        takeBack();
        docsStore.getState().setError(result.error.code);

        return;
    }

    // Typed while the deletion was out: there is no file left to write it to.
    cancelDocWrite(resource);
    shellStore.getState().removeResource(resource);
    docsStore.getState().forgetText(resource);
    await loadDocs(workspaceId);
}
