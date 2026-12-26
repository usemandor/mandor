import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Parser } from '@asyncapi/parser';
import type { InteropDirection } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { operationDirection } from '../../../src/asyncapi/import/operation-direction.js';

const parser = new Parser();

async function directionsIn(text: string): Promise<Record<string, InteropDirection>> {
    const { document } = await parser.parse(text);

    if (document === undefined) {
        throw new Error('the document does not parse');
    }

    return Object.fromEntries(
        document
            .operations()
            .all()
            .map((operation) => [operation.id() ?? '', operationDirection(operation)]),
    );
}

function textOf(fixture: string): string {
    return readFileSync(fileURLToPath(new URL(`../fixtures/${fixture}`, import.meta.url)), 'utf8');
}

describe('operationDirection', () => {
    /** In 2.x the word is for whoever talks to the application: publishing is sending to it. */
    it('sends what 2.x says others publish, and receives what they subscribe to', async () => {
        const directions = await directionsIn(`
asyncapi: 2.6.0
info: { title: Chat, version: 1.0.0 }
channels:
  chat:
    publish: { operationId: sayHello, message: { payload: { type: string } } }
    subscribe: { operationId: hearHello, message: { payload: { type: string } } }
`);

        expect(directions).toEqual({ sayHello: 'outgoing', hearHello: 'incoming' });
    });

    /** In 3.x the word is for the application itself: what it receives is what others send. */
    it('sends what 3.x says the application receives, and receives what it sends', async () => {
        const directions = await directionsIn(`
asyncapi: 3.0.0
info: { title: Chat, version: 1.0.0 }
channels:
  chat: { address: chat, messages: { hello: { payload: { type: string } } } }
operations:
  sayHello: { action: receive, channel: { $ref: '#/channels/chat' } }
  hearHello: { action: send, channel: { $ref: '#/channels/chat' } }
`);

        expect(directions).toEqual({ sayHello: 'outgoing', hearHello: 'incoming' });
    });

    it('reads the same application the same way, whichever version describes it', async () => {
        const [second, third] = await Promise.all(
            ['pasarela-2.yaml', 'pasarela-3.yaml'].map((each) => directionsIn(textOf(each))),
        );

        expect(second).toEqual({
            registrarPedido: 'incoming',
            recibirRecibo: 'outgoing',
            notificarRecibo: 'outgoing',
        });
        expect(third).toEqual(second);
    });
});
