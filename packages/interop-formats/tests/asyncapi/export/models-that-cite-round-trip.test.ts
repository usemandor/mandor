import { describe, expect, it } from 'vitest';

import { irToDocument } from '../../../src/asyncapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';
import {
    cite,
    contract,
    MAJORS,
    ONE_ITSELF,
    verdicts,
    type Schemas,
} from '../support/models-document.js';

async function left(text: string): Promise<string> {
    return JSON.stringify(irToDocument(await documentToInterop(text)));
}

type Exported = {
    channels: Record<string, { messages: Record<string, Record<string, object>> }>;
    components: { schemas: Schemas };
};

const SHARED: Schemas = {
    ...ONE_ITSELF,
    Envelope: { type: 'object', properties: { root: cite('Node') } },
};
const HEADERS = { type: 'object', properties: { trace: cite('Node') } };
const MESSAGE = { payload: cite('Envelope'), headers: HEADERS };
const VALUES = [{ root: { value: 'a', children: [{ value: 'b' }] } }, { root: { value: 1 } }];

describe('a document whose models cite one another leaving again', () => {
    it('writes each model among the components and every reference leads somewhere', async () => {
        const first = await left(contract('3.0.0', { message: MESSAGE, schemas: SHARED }));
        const written = JSON.parse(first) as Exported;
        const message = written.channels['room']?.messages['said'] ?? {};
        const references = [...first.matchAll(/"\$ref":"#\/components\/schemas\/([^"/]+)"/g)];

        expect(first).not.toContain('#/$defs/');
        expect(Object.keys(written.components.schemas)).toContain('Node');
        expect(
            references.map(([, name]) => written.components.schemas[String(name)]),
        ).not.toContain(undefined);
        expect(verdicts(message['payload'] ?? {}, VALUES, written.components.schemas)).toEqual([
            true,
            false,
        ]);
        expect(
            verdicts(message['headers'] ?? {}, [{ trace: {} }], written.components.schemas),
        ).toEqual([false]);
    });

    it('says the same the second time round, and the third', async () => {
        const first = await left(contract('2.6.0', { message: MESSAGE, schemas: SHARED }));
        const second = await left(first);

        expect(await left(second)).toBe(second);
        expect(second).toBe(first);
    });
});

const SAYING_LITTLE: Record<string, Schemas> = {
    'cite themselves': { B1: cite('B1') },
    'cite only each other': { B1: cite('B2'), B2: cite('B1') },
    'are a map of themselves': { B1: { type: 'object', additionalProperties: cite('B1') } },
};

/** The document as the workspace writes it: its items send the samples they opened with. */
async function leftAsStored(text: string): Promise<string> {
    const ir = await documentToInterop(text);
    const item = importResourcesOf(ir).find(({ place }) => place === 'item');
    const examples = [String(item?.fields['payload'])];
    const operations = ir.operations.map((operation) =>
        operation.message === undefined
            ? operation
            : { ...operation, message: { ...operation.message, examples } },
    );

    return JSON.stringify(irToDocument({ ...ir, operations }));
}

describe.each(Object.entries(SAYING_LITTLE))('models that %s', (_, schemas) => {
    it.each(MAJORS)('leave a %s document with no word of the sample', async (major) => {
        const sent = { message: { payload: cite('B1') }, schemas };
        const first = await leftAsStored(contract(major, sent));

        expect(first).not.toContain('x-mandor-painted');
        await expect(documentToInterop(first)).resolves.toBeDefined();
    });
});
