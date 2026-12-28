// `assert-sendable.ts`: what it refuses with `unsendable-value-error.ts`, and the part it names
// (`unsendable-part.ts`).
import { describe, expect, it } from 'vitest';

import { watchWsClient } from '../support/ws-client-watch.js';

/** Nothing listens there: what is refused is refused before anything is dialled. */
const URL = 'ws://127.0.0.1:9/';

describe('a handshake with characters that cannot be sent', () => {
    it('names the subprotocol that does not fit', () => {
        const { client } = watchWsClient(URL, { subprotocols: ['graphql-ws', 'a b'] });

        expect(() => {
            client.open();
        }).toThrow(expect.objectContaining({ part: 'subprotocol', answer: '"a b"' }));
        expect(client.state).toBe('closed');
    });

    it('names the header and the character that does not fit, never the value', () => {
        const { client } = watchWsClient(URL, { headers: { 'X-A': 'secreto €' } });

        expect(() => {
            client.open();
        }).toThrow(expect.objectContaining({ part: 'header', answer: 'X-A: "€"' }));
    });

    it('names a header whose name does not fit', () => {
        const { client } = watchWsClient(URL, { headers: { 'X A': 'v' } });

        expect(() => {
            client.open();
        }).toThrow(expect.objectContaining({ part: 'header', answer: '"X A"' }));
    });

    it('takes the Latin characters a header value can carry', () => {
        const { client } = watchWsClient(URL, { headers: { 'X-A': 'año\tñ' } });

        expect(() => {
            client.open();
        }).not.toThrow();
        client.dispose();
    });
});
