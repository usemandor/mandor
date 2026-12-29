import { describe, expect, it } from 'vitest';

import { docsSpace } from '../../src/doc/docs-space.js';

describe('the tree of the docs of a workspace', () => {
    it('lives in docs, orders its top in docs.yaml and tells a file by its exact name', () => {
        const { kind, root, workspaceId } = docsSpace('/repo', 'w1');

        expect([kind.dir, kind.orderFile, root, workspaceId]).toEqual([
            'docs',
            'docs.yaml',
            '/repo',
            'w1',
        ]);
        expect(kind.claimed({ kind: 'doc', name: 'A.md' })).toBe('A.md');
        expect(kind.isFile('a.txt')).toBe(false);
    });
});
