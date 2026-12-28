import type { ImportResource } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';
import {
    cite,
    contract,
    keptModels,
    keptVerdicts,
    layered,
    MAJORS,
    ONE_ITSELF,
    type Schemas,
    TWO_EACH_OTHER,
    verdicts,
} from '../support/models-document.js';

async function importedFrom(
    text: string,
): Promise<{ fields: ImportResource['fields']; models: Schemas }> {
    const ir = await documentToInterop(text);
    const item = importResourcesOf(ir).find(({ place }) => place === 'item');

    return { fields: item?.fields ?? {}, models: keptModels(ir) };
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
    it('keeps a model that holds itself once, and the item calls it by name', async () => {
        const sent = { message: { payload: cite('Node') }, schemas: ONE_ITSELF };
        const { fields, models } = await importedFrom(contract(major, sent));

        expect(parsed(fields['schema'])).toEqual({ $ref: 'Node' });
        expect(Object.keys(models)).toEqual(['Node']);
        expect(keptVerdicts({ $ref: 'Node' }, models, TREE)).toEqual([true, false, false]);
        expect(verdicts(cite('Node'), TREE, ONE_ITSELF)).toEqual([true, false, false]);
    });

    it('keeps two models that hold each other', async () => {
        const sent = { message: { payload: cite('A') }, schemas: TWO_EACH_OTHER };
        const { fields, models } = await importedFrom(contract(major, sent));
        const stored = parsed(fields['schema']);

        expect(Object.keys(models)).toEqual(['A', 'B']);
        expect(keptVerdicts(stored, models, PAIR)).toEqual(
            verdicts(cite('A'), PAIR, TWO_EACH_OTHER),
        );
        expect(keptVerdicts(stored, models, PAIR)).toEqual([true, false, false]);
    });

    it('keeps models shared layer upon layer once each, without walking every way', async () => {
        const sent = { message: { payload: cite('L0') }, schemas: layered(24) };
        const { fields, models } = await importedFrom(contract(major, sent));
        const values = [{ a: { b: {} } }, { a: { b: 1 } }];

        expect(Object.keys(models)).toHaveLength(24);
        expect(JSON.stringify(models).length).toBeLessThan(100_000);
        expect(keptVerdicts(parsed(fields['schema']), models, values)).toEqual([true, false]);
    });

    it('opens the item with a sample that meets the schema', async () => {
        const sent = { message: { payload: cite('Node') }, schemas: ONE_ITSELF };
        const { fields, models } = await importedFrom(contract(major, sent));
        const sample = parsed(fields['payload']);

        expect(sample).toHaveProperty('value');
        expect(keptVerdicts(parsed(fields['schema']), models, [sample])).toEqual([true]);
    });

    it('keeps headers that call a model calling it by name', async () => {
        const headers = { type: 'object', properties: { trace: cite('Node') } };
        const sent = { message: { payload: { type: 'string' }, headers }, schemas: ONE_ITSELF };
        const { fields } = await importedFrom(contract(major, sent));

        expect(fields['headers']).toMatchObject({ properties: { trace: { $ref: 'Node' } } });
        expect(fields['headers']).not.toHaveProperty('$defs');
    });

    it('keeps an example the parser cannot hold against a model set aside', async () => {
        const payload = { oneOf: [cite('A'), cite('B')] };
        const examples = [{ payload: { count: 2 } }];
        const sent = { message: { payload, examples }, schemas: TWO_EACH_OTHER };
        const { fields } = await importedFrom(contract(major, sent));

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
