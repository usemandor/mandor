import {
    claimStem,
    workspaceToIr,
    type FormatFile,
    type WorkspaceData,
} from '@mandor/interop-core';

import { irToDocument } from './interop-to-document.js';

/** The workspace as the one AsyncAPI document it describes, in a file named after it. */
export function documentsOf(data: WorkspaceData): FormatFile[] {
    const stem = claimStem(data.name, [], 'workspace', '.yaml');

    return [{ path: `${stem}.yaml`, document: irToDocument(workspaceToIr(data)) }];
}
