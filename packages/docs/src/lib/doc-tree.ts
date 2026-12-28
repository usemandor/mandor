import type { DocNode } from '@mandor/schema';
import { bridge, createFiledTree } from '@mandor/shell';

import { docsStore } from '../docs-store.js';
import { docPinKey } from './doc-pins.js';
import { loadDocs } from './load-docs.js';

/** The docs of the lateral: folders and pages, moved, pinned and deleted as any filed tree. */
export const docTree = createFiledTree<DocNode>({
    area: 'docs',
    store: docsStore,
    pinKey: docPinKey,
    read: loadDocs,
    disk: () => bridge.doc,
    folder: (path, title) => ({ kind: 'folder', path, title, children: [] }),
});
