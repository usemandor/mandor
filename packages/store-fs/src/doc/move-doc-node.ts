import { moveTreeNode, type TreeMove } from '../tree/move-tree-node.js';
import { docsSpace } from './docs-space.js';

export type DocMove = TreeMove;

/** Moves a doc or a folder of docs, and answers with the path it ends at. */
export function moveDocNode(root: string, workspaceId: string, move: DocMove): Promise<string> {
    return moveTreeNode(docsSpace(root, workspaceId), move);
}
