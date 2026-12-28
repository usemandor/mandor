import { describe, expect, it } from 'vitest';

import { pinSetRequestSchema } from '../../src/pins/pin-set.js';
import { pinsLoadRequestSchema, pinsLoadResultSchema } from '../../src/pins/pins-load.js';
import { pinsSchema } from '../../src/pins/pins-schema.js';
import { defaultPins } from '../../src/testing/default-pins.js';

describe('pins contract', () => {
    it('takes ids and doc file names, and nothing that walks the disk', () => {
        const ask = { workspaceId: 'ws', area: 'docs', pinned: true };

        expect(pinSetRequestSchema.safeParse({ ...ask, key: 'Notas de la API.md' }).success).toBe(
            true,
        );
        expect(pinSetRequestSchema.safeParse({ ...ask, key: '0abc123def45' }).success).toBe(true);
        expect(pinSetRequestSchema.safeParse({ ...ask, key: '../secretos.md' }).success).toBe(
            false,
        );
        expect(pinSetRequestSchema.safeParse({ ...ask, key: 'a/b' }).success).toBe(false);
    });

    it('files only ids among the collections', () => {
        const none = { collections: [], docs: [], models: [] };

        expect(pinsSchema.safeParse({ ...none, collections: ['a.md'] }).success).toBe(false);
    });

    it('files a model by its file, never among the docs', () => {
        const none = { collections: [], docs: [], models: [] };
        const model = ['Order.model.yaml'];

        expect(pinsSchema.safeParse({ ...none, models: model }).success).toBe(true);
        expect(pinsSchema.safeParse({ ...none, docs: model }).success).toBe(false);
    });

    it('asks for one workspace', () => {
        expect(pinsLoadRequestSchema.safeParse({ workspaceId: '..' }).success).toBe(false);
    });

    it('answers the double with nothing pinned, in the shape the window reads', async () => {
        const answer = await defaultPins().load({ workspaceId: 'ws' });

        expect(pinsLoadResultSchema.parse(answer)).toEqual({
            ok: true,
            value: { collections: [], docs: [], models: [] },
        });
        await expect(
            defaultPins().set({ workspaceId: 'ws', area: 'docs', key: 'a.md', pinned: true }),
        ).resolves.toMatchObject({ ok: true });
    });
});
