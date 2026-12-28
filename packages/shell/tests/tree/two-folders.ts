/** A node as a tree of the lateral holds it: a folder has `children`, a leaf none. */
export type Node = { path: string; children?: Node[] };

/** Two folders of two leaves each, and a leaf loose at the top. */
export const TWO_FOLDERS: Node[] = [
    { path: 'guides', children: [{ path: 'guides/a.md' }, { path: 'guides/b.md' }] },
    { path: 'api', children: [{ path: 'api/c.md' }, { path: 'api/d.md' }] },
    { path: 'readme.md' },
];
