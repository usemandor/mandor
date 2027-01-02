import { describe, expect, it } from 'vitest';

import { sseHeadersOf } from '../../src/sse/sse-headers.js';

const OWN = { Accept: 'text/event-stream', 'Cache-Control': 'no-cache' };

describe('the headers of a request for a stream', () => {
    it('asks for a stream and for nothing kept', () => {
        expect(sseHeadersOf(undefined, undefined)).toEqual(OWN);
    });

    it('lets the ones of the person win, however they are written', () => {
        expect(sseHeadersOf({ accept: 'text/plain', 'X-Team': 'a' }, undefined)).toEqual({
            accept: 'text/plain',
            'Cache-Control': 'no-cache',
            'X-Team': 'a',
        });
    });

    /** A request pasted from another tool brings them: Request leaves them out too. */
    it('leaves out the lines of the connection and the length of a body there is none of', () => {
        const pasted = {
            'Keep-Alive': 'timeout=5',
            upgrade: 'h2c',
            Expect: '100-continue',
            'TRANSFER-ENCODING': 'chunked',
            'Content-Length': '5',
            Connection: 'keep-alive',
        };

        expect(sseHeadersOf(pasted, undefined)).toEqual({ ...OWN, Connection: 'keep-alive' });
    });

    it('keeps the id the person wrote until the stream says one', () => {
        expect(sseHeadersOf({ 'last-event-id': '3' }, undefined)).toEqual({
            ...OWN,
            'last-event-id': '3',
        });
    });

    it('puts the id of the stream in the place of the one the person wrote', () => {
        expect(sseHeadersOf({ 'last-event-id': '3' }, '8')).toEqual({
            ...OWN,
            'Last-Event-ID': '8',
        });
    });

    it('writes an id as its UTF-8 bytes', () => {
        const sent = sseHeadersOf(undefined, 'año-€')['Last-Event-ID'] ?? '';

        expect(Buffer.from(sent, 'latin1').toString('utf8')).toBe('año-€');
    });

    it.each(['', 'a\u0001b'])('sends no id for %j, not even the one of the person', (id) => {
        expect(sseHeadersOf({ 'Last-Event-ID': '3' }, id)).toEqual(OWN);
    });
});
