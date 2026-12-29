import type { Result } from '@mandor/ipc';
import type { DocNode } from '@mandor/schema';

import { bridge, createLandedRead, landFiledTree } from '@mandor/shell';

import { docsStore } from '../docs-store.js';

/** The docs on screen are the ones of the open workspace, as they were asked for last. */
const readLanded = createLandedRead();

/** Lists the docs of the open workspace, replacing whatever the previous one left behind. */
export function loadDocs(workspaceId: string): Promise<Result<DocNode[]>> {
    return readLanded(
        workspaceId,
        () => bridge.doc.list({ workspaceId }),
        (result: Result<DocNode[]>) => {
            if (result.ok) {
                landFiledTree({ area: 'docs', store: docsStore }, workspaceId, result.value);
            }
        },
    );
}
