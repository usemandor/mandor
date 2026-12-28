import { describe, expect, it } from 'vitest';

import { docListResultSchema } from '../../src/index.js';

describe('the doc:list result', () => {
    it('carries the docs and their folders as one tree', () => {
        const listed = [
            {
                kind: 'folder',
                path: 'k3m9x2q7',
                title: 'Guías',
                children: [
                    {
                        kind: 'doc',
                        path: 'k3m9x2q7/uso.md',
                        name: 'uso.md',
                        title: 'Guía de uso',
                    },
                ],
            },
        ];

        expect(docListResultSchema.parse({ ok: true, value: listed })).toEqual({
            ok: true,
            value: listed,
        });
    });

    it('rejects a doc whose file name is not one markdown file', () => {
        const wrong = {
            ok: true,
            value: [{ kind: 'doc', path: '../fuera', name: '../fuera', title: 'Fuera' }],
        };

        expect(docListResultSchema.safeParse(wrong).success).toBe(false);
    });
});
