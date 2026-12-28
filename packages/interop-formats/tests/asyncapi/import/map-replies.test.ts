import { describe, expect, it } from 'vitest';

import { parseAsyncapiDocument } from '../../../src/asyncapi/document/parse-asyncapi-document.js';
import { type MappedOperation, repliesOf } from '../../../src/asyncapi/import/map-replies.js';

const reply = { channel: { $ref: '#/channels/answers' } };
const asks = { action: 'receive', channel: { $ref: '#/channels/asked' }, reply };

/** The operations of a 3.x document as the mapper hands them over, each with a shared of its own. */
async function mappedOf(operations: Record<string, unknown>): Promise<MappedOperation[]> {
    const { document } = await parseAsyncapiDocument(
        JSON.stringify({
            asyncapi: '3.0.0',
            info: { title: 't', version: '1' },
            channels: {
                asked: { messages: { ask: {} } },
                answers: { messages: { ok: {}, failed: {} } },
            },
            operations,
        }),
    );

    return document
        .operations()
        .all()
        .map((operation) => ({
            operation,
            name: operation.id() ?? '',
            shared: {
                channel: 'asked',
                direction: 'outgoing',
                security: ['key'],
                extras: { summary: 'Asks', tags: [{ name: 'orders' }] },
            },
        }));
}

describe('what the reply of an operation brings', () => {
    it('brings each answer once, though two operations are answered by it', async () => {
        const replies = repliesOf(await mappedOf({ asks, again: asks }), {});

        expect(replies.map(({ name, channel, direction }) => [name, channel, direction])).toEqual([
            ['ok', 'answers', 'incoming'],
            ['failed', 'answers', 'incoming'],
        ]);
    });

    it('takes from the operation its tags, never its summary or its credentials', async () => {
        const [answer] = repliesOf(await mappedOf({ asks }), {});

        expect(answer).toMatchObject({ reply: true, security: [] });
        expect(answer?.extras).toEqual({ tags: [{ name: 'orders' }] });
    });

    it('brings nothing for a reply that names no channel and no message', async () => {
        const mapped = await mappedOf({
            asks: { ...asks, reply: { address: { location: '$message.header#/replyTo' } } },
        });

        expect(repliesOf(mapped, {})).toEqual([]);
    });
});
