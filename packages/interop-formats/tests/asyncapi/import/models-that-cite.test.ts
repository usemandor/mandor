import type { ImportResource } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';
import {
    cite,
    contract,
    layered,
    MAJORS,
    ONE_ITSELF,
    TWO_EACH_OTHER,
    verdicts,
} from '../support/models-document.js';

async function itemOf(text: string): Promise<ImportResource['fields']> {
    const resources = importResourcesOf(await documentToInterop(text));
    const item = resources.find(({ place }) => place === 'item');

    return item?.fields ?? {};
}

function parsed(text: unknown): Record<string, unknown> {
    return JSON.parse(String(text)) as Record<string, unknown>;
}

const TREE = [
    { value: 'a', children: [{ value: 'b', children: [] }] },
    { value: 'a', children: [{ value: 3 }] },
    { children: [] },
];
const PAIR = [
    { name: 'x', b: { count: 1, a: { name: 'y' } } },
    { name: 'x', b: { count: 'one' } },
    { b: { a: { b: { a: { name: 7 } } } } },
];

describe.each(MAJORS)('a %s document whose models cite one another', (major) => {
    it('imports a model that holds itself, written once beside the payload', async () => {
        const sent = { message: { payload: cite('Node') }, schemas: ONE_ITSELF };
        const fields = await itemOf(contract(major, sent));
        const stored = parsed(fields['schema']);

        expect(Object.keys(stored['$defs'] ?? {})).toEqual(['Node']);
        expect(verdicts(stored, TREE)).toEqual([true, false, false]);
        expect(verdicts(cite('Node'), TREE, ONE_ITSELF)).toEqual([true, false, false]);
    });

    it('imports two models that hold each other', async () => {
        const sent = { message: { payload: cite('A') }, schemas: TWO_EACH_OTHER };
        const fields = await itemOf(contract(major, sent));
        const stored = parsed(fields['schema']);

        expect(Object.keys(stored['$defs'] ?? {}).toSorted()).toEqual(['A', 'B']);
        expect(verdicts(stored, PAIR)).toEqual(verdicts(cite('A'), PAIR, TWO_EACH_OTHER));
        expect(verdicts(stored, PAIR)).toEqual([true, false, false]);
    });

    it('writes models shared layer upon layer once each, without walking every way', async () => {
        const sent = { message: { payload: cite('L0') }, schemas: layered(24) };
        const fields = await itemOf(contract(major, sent));

        expect(String(fields['schema']).length).toBeLessThan(100_000);
        expect(verdicts(parsed(fields['schema']), [{ a: { b: {} } }, { a: { b: 1 } }])).toEqual([
            true,
            false,
        ]);
    });

    it('opens the item with a sample that meets the schema', async () => {
        const sent = { message: { payload: cite('Node') }, schemas: ONE_ITSELF };
        const fields = await itemOf(contract(major, sent));
        const sample = parsed(fields['payload']);

        expect(sample).toHaveProperty('value');
        expect(verdicts(parsed(fields['schema']), [sample])).toEqual([true]);
    });

    it('keeps headers of a model that holds itself readable on their own', async () => {
        const headers = { type: 'object', properties: { trace: cite('Node') } };
        const sent = { message: { payload: { type: 'string' }, headers }, schemas: ONE_ITSELF };
        const fields = await itemOf(contract(major, sent));

        expect(fields['headers']).toMatchObject({
            properties: { trace: { $ref: '#/$defs/Node' } },
            $defs: { Node: { required: ['value'] } },
        });
    });

    it('keeps an example the parser cannot hold against a model set aside', async () => {
        const payload = { oneOf: [cite('A'), cite('B')] };
        const examples = [{ payload: { count: 2 } }];
        const sent = { message: { payload, examples }, schemas: TWO_EACH_OTHER };
        const fields = await itemOf(contract(major, sent));

        expect(parsed(fields['payload'])).toEqual({ count: 2 });
    });

    it('still refuses a document that does not meet the specification', async () => {
        const sent = { message: { payload: cite('Node') }, schemas: ONE_ITSELF };
        const broken = parsed(contract(major, sent));

        delete broken['info'];

        await expect(documentToInterop(JSON.stringify(broken))).rejects.toThrow(/info/);
    });

    it('still refuses a reference to a model the document does not hold', async () => {
        const schemas = { ...ONE_ITSELF, Lost: { items: cite('Nowhere') } };
        const sent = { message: { payload: cite('Node') }, schemas };

        await expect(documentToInterop(contract(major, sent))).rejects.toThrow(/Nowhere/);
    });
});
