import {
    GRPC_MESSAGE_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    OPERATION_ITEM_KIND,
} from '@mandor/schema';

import type { WorkspaceData, WorkspaceFolderNode } from './workspace-data.js';

/**
 * The workspace as a document can say it. A GraphQL operation of a socket has no place in one: it
 * is neither a request a path answers to nor a message a channel carries, and written as a
 * message it would speak keys no document allows. A gRPC call has none either: it names a method
 * of a contract, not a path, and neither does the message a gRPC connection sends to one. The
 * formats say them as not written, so what they are handed never carries them.
 */
const UNSAYABLE: ReadonlySet<string> = new Set([
    OPERATION_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    GRPC_MESSAGE_ITEM_KIND,
]);

/** The workspace without the items no document has a place for. */
export function withoutOperations(workspace: WorkspaceData): WorkspaceData {
    return { ...workspace, collections: workspace.collections.map(levelWithoutOperations) };
}

function levelWithoutOperations(level: WorkspaceFolderNode): WorkspaceFolderNode {
    return {
        ...level,
        folders: level.folders.map(levelWithoutOperations),
        items: level.items.filter((item) => !UNSAYABLE.has(item.kind)),
    };
}
