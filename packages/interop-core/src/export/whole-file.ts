import type { FormatDocument, FormatFile } from '../format/interop-format.js';
import type { WorkspaceData } from '../workspace/workspace-data.js';
import { claimStem } from './claim-stem.js';

/** The files of a format that writes a workspace whole: one, named after it. */
export function wholeFile(
    data: WorkspaceData,
    extension: string,
    document: FormatDocument,
): FormatFile[] {
    const stem = claimStem(data.name, [], 'workspace', extension);

    return [{ path: `${stem}${extension}`, of: data.name, document }];
}
