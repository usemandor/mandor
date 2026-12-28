import type { DocNode } from '@mandor/schema';

/** A doc at the top of `docs/`, or inside the folder of that path. */
export function docNode(name: string, title: string, folder = ''): DocNode {
    return { kind: 'doc', path: folder === '' ? name : `${folder}/${name}`, name, title };
}

export function folderNode(path: string, title: string, children: DocNode[] = []): DocNode {
    return { kind: 'folder', path, title, children };
}
