// The channels of a shared response (`response-channels`): `response-bridge` and what it answers, `response-answer`.

import { describe, expect, it } from 'vitest';

import { modelMoveRequestSchema } from '../../src/named-model/model-move.js';
import { responseCreateRequestSchema } from '../../src/named-response/response-create.js';
import { responseDeleteRequestSchema } from '../../src/named-response/response-delete.js';
import { responseReadRequestSchema } from '../../src/named-response/response-read.js';
import { responseRenameRequestSchema } from '../../src/named-response/response-rename.js';
import {
    responseAddRequestSchema,
    responseRemoveRequestSchema,
} from '../../src/named-response/response-calls.js';
import { responseUsesRequestSchema } from '../../src/named-response/response-uses.js';
import { responseWriteRequestSchema } from '../../src/named-response/response-write.js';
import { createFakeBridge } from '../../src/testing/fake-bridge.js';

const ONE = { workspaceId: 'ws', name: 'NotFound' };

describe('what a window may ask about a shared response', () => {
    it.each([
        ['create', responseCreateRequestSchema, ONE],
        ['delete', responseDeleteRequestSchema, ONE],
        ['read', responseReadRequestSchema, ONE],
        ['write', responseWriteRequestSchema, ONE],
        ['rename', responseRenameRequestSchema, { ...ONE, to: 'Missing' }],
        ['add', responseAddRequestSchema, { ...ONE, under: 'shop' }],
        ['remove', responseRemoveRequestSchema, { ...ONE, paths: ['shop/create'] }],
    ])('takes %s by a name that names a file, and no path', (_call, schema, request) => {
        expect(schema.safeParse(request).success).toBe(true);
        expect(schema.safeParse({ ...request, name: '../x' }).success).toBe(false);
    });

    it('asks where several are used at once', () => {
        const asked = (names: string[]) =>
            responseUsesRequestSchema.safeParse({ workspaceId: 'ws', names }).success;

        expect(asked(['NotFound', 'Conflict'])).toBe(true);
        expect(asked([])).toBe(false);
        expect(asked(['../x'])).toBe(false);
    });

    it('writes only what is sent', () => {
        expect(responseWriteRequestSchema.parse({ ...ONE, status: '410' })).toEqual({
            ...ONE,
            status: '410',
        });
    });

    it('takes a response file where a model goes in the tree', () => {
        const move = {
            workspaceId: 'ws',
            from: 'errors/NotFound.response.yaml',
            parent: '',
            before: 'Order.response.yaml',
        };

        expect(modelMoveRequestSchema.safeParse(move).success).toBe(true);
    });

    it('answers on a fake bridge where nothing is wrong', async () => {
        const { response } = createFakeBridge();

        await expect(response.create(ONE)).resolves.toEqual({ ok: true, value: 'NotFound' });
        await expect(response.add({ ...ONE, under: 'shop' })).resolves.toEqual({
            ok: true,
            value: { paths: [], had: 0 },
        });
    });
});
