import { describe, expect, it } from 'vitest';

import { messageOf } from '../../../src/asyncapi/import/map-messages.js';
import { parseAsyncapiDocument } from '../../../src/asyncapi/document/parse-asyncapi-document.js';
import type { InteropMessage, InteropPayloadSchema } from '@mandor/interop-core';

const OBJECT_MESSAGE = { payload: { type: 'object' }, examples: [{ payload: { id: '1' } }] };

async function messageOfFixture(written: Record<string, unknown> = OBJECT_MESSAGE): Promise<{
    message: InteropMessage;
    payloadSchemas: Record<string, InteropPayloadSchema>;
}> {
    const { document, raw } = await parseAsyncapiDocument(
        JSON.stringify({
            asyncapi: '3.0.0',
            info: { title: 't', version: '1' },
            channels: {
                a: {
                    messages: { m: written },
                },
            },
        }),
    );

    const payloadSchemas: Record<string, InteropPayloadSchema> = {};
    const channel = document.channels().all()[0];

    if (channel === undefined) {
        throw new Error('the fixture has no channel');
    }

    const channelMessage = channel.messages().all()[0];

    if (channelMessage === undefined) {
        throw new Error('the fixture has no message');
    }

    const shaped = raw as { channels?: { a?: { messages?: { m?: Record<string, unknown> } } } };
    const message = messageOf(
        channelMessage,
        shaped.channels?.a?.messages?.m,
        'entrega',
        payloadSchemas,
    );

    return { message: message, payloadSchemas };
}

describe('messageOf', () => {
    it('registers the payload schema under the name of the message and points at it', async () => {
        const { message, payloadSchemas } = await messageOfFixture();

        expect(message.payloadSchema).toBe('m');
        expect(payloadSchemas['m']?.text).toContain('"type"');
    });

    it('reads as json what the document wrote as a JSON Schema', async () => {
        const { message } = await messageOfFixture();

        expect(message.payloadType).toBe('json');
    });

    it('keeps the sample payloads the document shipped', async () => {
        const { message } = await messageOfFixture();

        expect(message.examples).toEqual(['{\n  "id": "1"\n}']);
    });

    it('reads a payload as the type its content type says, and keeps a sample of text as it came', async () => {
        const text = await messageOfFixture({
            contentType: 'text/plain',
            examples: [{ payload: 'hola' }],
        });
        const binary = await messageOfFixture({
            contentType: 'application/octet-stream',
            examples: [{ payload: 'AAEC' }],
        });

        expect(text.message).toMatchObject({ payloadType: 'text', examples: ['hola'] });
        expect(binary.message).toMatchObject({ payloadType: 'binary', examples: ['AAEC'] });
    });

    it('writes out a sample that is not a string even where the payload reads as text', async () => {
        const { message } = await messageOfFixture({
            contentType: 'text/plain',
            examples: [{ payload: { id: '1' } }],
        });

        expect(message.examples).toEqual(['{\n  "id": "1"\n}']);
    });

    it('opens with the text no example could say, before the examples', async () => {
        const { message } = await messageOfFixture({
            ...OBJECT_MESSAGE,
            'x-mandor-payload': '{ "id": {{id}} }',
        });

        expect(message.payload).toBe('{ "id": {{id}} }');
        expect(message.examples).toHaveLength(2);
        expect(message.extras).toEqual({});
    });

    it('takes no payload from an example that only shows headers', async () => {
        const { message } = await messageOfFixture({
            payload: { type: 'object' },
            examples: [{ name: 'traza', summary: 'Con traza', headers: { traza: '1' } }],
        });

        expect(message.examples).toEqual([]);
        expect(message.payload).toBeUndefined();
    });

    it('says nothing of the way it reads a message that has no payload and no content type', async () => {
        const { message } = await messageOfFixture({ name: 'vacio' });

        expect(message.payloadType).toBeUndefined();
    });

    it('keeps the content type as a loose key unless it is the one that says the type', async () => {
        const canonical = await messageOfFixture({
            ...OBJECT_MESSAGE,
            contentType: 'application/json',
        });
        const other = await messageOfFixture({ ...OBJECT_MESSAGE, contentType: 'application/xml' });

        expect(canonical.message.extras).toEqual({});
        expect(other.message.extras).toEqual({ contentType: 'application/xml' });
    });
});
