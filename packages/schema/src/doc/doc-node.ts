import { z } from 'zod';

import { docNameSchema } from './doc-name-schema.js';

/**
 * One line of the tree of the docs of a workspace. A folder is named by the person and filed
 * under an id; a doc is filed under its file name, which is its identity wherever it sits, so
 * moving it breaks no link. `path` says where it sits: folder ids, and the file name of a doc.
 * Two folders can hold one file name after a hand edit or a merge: the doc is one of the two
 * files, and the other is marked `duplicate`, which only its own path reaches.
 */
export type DocNode =
    | { kind: 'folder'; path: string; title: string; children: DocNode[] }
    | { kind: 'doc'; path: string; name: string; title: string; duplicate?: true | undefined };

export const docNodeSchema: z.ZodType<DocNode> = z.lazy(() =>
    z.discriminatedUnion('kind', [
        z.object({
            kind: z.literal('folder'),
            path: z.string(),
            title: z.string(),
            children: z.array(docNodeSchema),
        }),
        z.object({
            kind: z.literal('doc'),
            path: z.string(),
            name: docNameSchema,
            title: z.string(),
            duplicate: z.literal(true).optional(),
        }),
    ]),
);

/** A doc of the tree with the names of the folders it sits in, the outermost first. */
export type FiledDoc = { name: string; title: string; folder: string[] };

/** A path of the tree cut in the folder it hangs from and the key it has there. */
export function docPlace(path: string): { parent: string; key: string } {
    const at = path.lastIndexOf('/');

    return at < 0
        ? { parent: '', key: path }
        : { parent: path.slice(0, at), key: path.slice(at + 1) };
}

/** A doc of the tree with where its file is. */
export type TreeDoc = FiledDoc & { path: string };

/**
 * The docs of a tree in the order it is read: depth first, a folder where it stands. A file that
 * repeats the name of another is not a doc of its own, so it is not among them.
 */
export function docsInTree(nodes: readonly DocNode[], folder: string[] = []): TreeDoc[] {
    return nodes.flatMap((node): TreeDoc[] => {
        if ('children' in node) {
            return docsInTree(node.children, [...folder, node.title]);
        }

        return node.duplicate === true
            ? []
            : [{ name: node.name, title: node.title, folder, path: node.path }];
    });
}

/** The docs of a tree as they are listed, searched and linked. */
export function docsOfTree(nodes: readonly DocNode[]): FiledDoc[] {
    return docsInTree(nodes).map(({ name, title, folder }) => ({ name, title, folder }));
}
