import { childPath, docFileName, freeName, newId, type ResourceUri } from '@mandor/schema';
import { bridge, originName } from '@mandor/shell';

import { docsStore } from '../docs-store.js';
import { closeDocTabs } from './close-doc-tabs.js';
import { writeDocsAhead } from './doc-list.js';
import { docResource } from './doc-resource.js';
import { openDoc } from './open-doc.js';
import { cancelDocWrite } from './pending-doc-write.js';
import { showDocLine } from './show-doc-line.js';

/**
 * Makes one doc and opens it, under the word it is born with — numbered when another doc wears
 * it — and leaves its row naming it: a title nobody typed keeps that word. Row, tab and field are
 * on screen at once; the file follows, under the name the window drew for it.
 *
 * It opens because that is what making one is for. What it opens on is not decided here: the
 * doc is empty, and an empty doc is shown as the editor by whoever draws the tab.
 */
export async function createDoc(workspaceId: string, title: string, folder = ''): Promise<void> {
    const name = docFileName(newId());
    const taken = docsStore.getState().docs.map((doc) => doc.title);
    const born = freeName(title, taken);
    const resource = docResource(originName(), workspaceId, name);
    const path = childPath(folder, name);

    // Its text is known before the file is there: nothing is read for it.
    docsStore.getState().setText(resource, '');

    const made = writeDocsAhead(workspaceId, [
        {
            change: { kind: 'add', parent: folder, node: { kind: 'doc', path, name, title: born } },
            write: () => bridge.doc.create({ workspaceId, name, title: born, folder }),
        },
    ]);

    openDoc(workspaceId, name);
    showDocLine(workspaceId, path);
    docsStore.getState().nameJustMade(path);

    if (!(await made)) {
        takeBackUnmade(path, resource);
    }
}

/** A doc disk refused. What somebody already wrote in it stays in its tab, to be taken from there. */
function takeBackUnmade(path: string, resource: ResourceUri): void {
    const store = docsStore.getState();

    cancelDocWrite(resource);

    if (store.renaming === path) {
        store.setRenaming(null);
    }

    if ((store.texts[resource] ?? '') === '') {
        closeDocTabs(resource);
    }
}
