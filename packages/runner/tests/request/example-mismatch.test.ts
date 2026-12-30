import { loadSchemaChecker } from '@mandor/validate';
import { beforeAll, describe, expect, it } from 'vitest';

import { callsModel, exampleMismatch } from '../../src/request/example-mismatch.js';

const MODELS = new Map([
    ['Order', '{"type":"object","properties":{"line":{"$ref":"Line"}}}'],
    ['Line', '{"type":"integer"}'],
]);

beforeAll(async () => {
    await loadSchemaChecker();
});

describe('an example beside its schema', () => {
    it('is told with each field that does not meet it, models included', async () => {
        const found = await exampleMismatch(
            { schema: '{"$ref":"Order"}', body: '{"line":"one"}' },
            MODELS,
        );

        expect(found?.differences.map(({ field }) => field)).toEqual(['/line']);
    });

    it('is not judged when a variable fills it later, or when the schema checks nothing', async () => {
        await expect(
            exampleMismatch({ schema: '{"type":"integer"}', body: '{{id}}' }, MODELS),
        ).resolves.toBeUndefined();
        await expect(
            exampleMismatch({ schema: '{"$ref":"Gone"}', body: '1' }, MODELS),
        ).resolves.toBeUndefined();
    });

    it('tells nothing of a text of a type its schema cannot read', async () => {
        const schema = '{"type":"object"}';
        const headers = [{ name: 'Content-Type', value: 'application/xml' }];

        await expect(
            exampleMismatch({ schema, body: '<a/>', contentType: 'application/xml' }, MODELS),
        ).resolves.toBeUndefined();
        await expect(
            exampleMismatch({ schema, body: '<a/>', headers }, MODELS),
        ).resolves.toBeUndefined();
        await expect(
            exampleMismatch({ schema, body: '<a/>', contentType: 'application/json' }, MODELS),
        ).resolves.toMatchObject({ differences: [{ expected: 'must be object' }] });
    });

    it('knows the models its schema calls, directly or through another', () => {
        expect(callsModel('{"$ref":"Order"}', 'Line', MODELS)).toBe(true);
        expect(callsModel('{"$ref":"Line"}', 'Order', MODELS)).toBe(false);
    });

    it('counts a call to a model nobody has, which leads no further', () => {
        expect(callsModel('{"$ref":"Gone"}', 'Gone', MODELS)).toBe(true);
        expect(callsModel('{"$ref":"Gone"}', 'Line', MODELS)).toBe(false);
    });
});
