import { documentYamlOf, recordAt, type WorkspaceData, workspaceToIr } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { dropSamples } from '../../../src/asyncapi/export/drop-samples.js';
import { irToDocument } from '../../../src/asyncapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { sampledPayload } from '../../../src/asyncapi/import/payload-of-message.js';

const DOCUMENT = `
asyncapi: 3.0.0
info: { title: Sala, version: 1.0.0 }
channels:
  sala:
    address: /sala
    messages:
      entra:
        payload: { $ref: '#/components/schemas/Entrada' }
      sale:
        payload: { type: object, properties: { quien: { type: string } } }
        examples: [{ payload: { quien: ana } }]
operations:
  entra: { action: send, channel: { $ref: '#/channels/sala' }, messages: [{ $ref: '#/channels/sala/messages/entra' }] }
  sale: { action: send, channel: { $ref: '#/channels/sala' }, messages: [{ $ref: '#/channels/sala/messages/sale' }] }
components:
  schemas:
    Entrada: { type: object, properties: { id: { type: integer }, mote: { type: string } } }
`;

async function exported(text: string): Promise<Record<string, unknown>> {
    return irToDocument(await documentToInterop(text));
}

function messageOf(document: Record<string, unknown>, name: string): Record<string, unknown> {
    return recordAt(recordAt(recordAt(recordAt(document, 'channels'), 'sala'), 'messages'), name);
}

const TOTAL = '{"type":"object","properties":{"total":{"type":"number"}}}';

/** The message an import leaves: the schema and, to open with, a payload of the given text. */
function importedMessage(name: string, payload: string) {
    const body = {
        channel: '/sala',
        direction: 'outgoing',
        payload,
        payloadType: 'json',
        schema: TOTAL,
    };

    return { kind: 'message', name, tags: [], body };
}

function workspaceOf(...items: ReturnType<typeof importedMessage>[]): WorkspaceData {
    const settings = { variables: [], headers: [] };

    return {
        name: 'Sala',
        connections: [],
        environments: [],
        globals: [],
        docs: [],
        collections: [{ name: 'C', settings, folders: [], items }],
    };
}

describe('the samples of a message nobody wrote', () => {
    it('writes the schema alone, and keeps the sample somebody wrote', async () => {
        const document = await exported(DOCUMENT);

        expect(messageOf(document, 'entra')['payload']).toBeDefined();
        expect(messageOf(document, 'entra')['examples']).toBeUndefined();
        expect(messageOf(document, 'sale')['examples']).toEqual([{ payload: { quien: 'ana' } }]);
    });

    it('writes no sample for a message that opens with the one its schema makes', async () => {
        await documentToInterop(DOCUMENT);

        const made = importedMessage('made', sampledPayload(TOTAL, 'json'));
        const own = importedMessage('own', '{"total": 12}');
        const document = irToDocument(workspaceToIr(workspaceOf(made, own)));
        const written = JSON.stringify(document);

        expect(written.match(/"examples"/gu)).toHaveLength(1);
        expect(written).toContain('"payload":{"total":12}');
    });

    it('writes the same document again after reading what it wrote', async () => {
        const first = documentYamlOf(await exported(DOCUMENT));

        expect(documentYamlOf(await exported(first))).toBe(first);
    });

    it('takes from a shared message the sample an import would make, and no other', async () => {
        await documentToInterop(DOCUMENT);

        const payload = { type: 'object', properties: { id: { type: 'integer' } } };
        const text = sampledPayload(JSON.stringify(payload, null, 2), 'json');
        const made = { payload, examples: [{ payload: JSON.parse(text) as unknown }] };
        const written = { payload, examples: [{ payload: { id: 7 } }] };

        dropSamples({ components: { messages: { made, written } } });

        expect(made).toEqual({ payload });
        expect(written.examples).toHaveLength(1);
    });
});
