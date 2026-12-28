import type { DocNode } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { docTreeView } from '../src/lib/doc-tree-view.js';

describe('how the tree of docs answers', () => {
    it('names its lines after docs and gives a copy no name to type', () => {
        const doc: DocNode = { kind: 'doc', path: 'guide.md', name: 'guide.md', title: 'guide' };

        expect(docTreeView.part).toBe('doc');
        expect(docTreeView.renamable(doc)).toBe(true);
        expect(docTreeView.renamable({ ...doc, duplicate: true })).toBe(false);
    });
});
