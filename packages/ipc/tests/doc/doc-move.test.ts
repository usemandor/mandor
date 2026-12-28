import { describe, expect, it } from 'vitest';

import { docMoveRequestSchema } from '../../src/index.js';

const MOVE = { workspaceId: 'eventos', from: 'uso.md', parent: 'guias', before: null };

describe('the doc:move request', () => {
    it('takes a doc or a folder by its path, above a sibling or at the end', () => {
        expect(docMoveRequestSchema.safeParse(MOVE).success).toBe(true);
        expect(
            docMoveRequestSchema.safeParse({ ...MOVE, from: 'a/b', parent: '', before: 'x.md' })
                .success,
        ).toBe(true);
    });

    /** The path reaches a `join`: nothing that climbs out of the docs is one. */
    it.each(['../fuera', 'a/../b', 'a//b.md', 'uso.md/dentro', ''])('rejects %j', (from) => {
        expect(docMoveRequestSchema.safeParse({ ...MOVE, from }).success).toBe(false);
    });
});
