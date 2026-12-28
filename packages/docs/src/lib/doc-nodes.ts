import type { DocNode } from '@mandor/schema';
import { isCopy } from '@mandor/shell';

/** The doc nodes of a line: itself, or every doc under it when it is a folder. */
export function docsWithin(node: DocNode): Extract<DocNode, { kind: 'doc' }>[] {
    return 'children' in node ? node.children.flatMap(docsWithin) : [node];
}

/** Where the doc of that file name stands in the tree, if it is there. */
export function docPathOf(nodes: readonly DocNode[], name: string): string | null {
    const found = nodes.flatMap(docsWithin).find((doc) => doc.name === name && !isCopy(doc));

    return found?.path ?? null;
}

/** The paths of every folder of the tree. */
export function docFolderPaths(nodes: readonly DocNode[]): string[] {
    return nodes.flatMap((node) =>
        'children' in node ? [node.path, ...docFolderPaths(node.children)] : [],
    );
}
