import { describe, expect, it } from 'vitest';

import { argumentsOf, arrivedSizeOf, messageOf } from '../../src/client/socketio-message.js';
import { DEEP_JSON } from '../support/deep-json.js';

/** What the arguments of an event are made into, before the timeline sees them. */
describe('the frame of the arguments an event came with', () => {
    it('takes the callback the protocol appends out of them, and nothing else', () => {
        const answer = () => undefined;

        expect(argumentsOf([{ id: 1 }, answer])).toEqual([{ id: 1 }]);
        expect(argumentsOf([answer])).toEqual([]);
        expect(argumentsOf(['a', 'b'])).toEqual(['a', 'b']);
        expect(argumentsOf([])).toEqual([]);
    });

    it('keeps one argument as it came: text as text, bytes as bytes, a value as its JSON', () => {
        expect(messageOf(['hola'])).toEqual({ kind: 'text', data: 'hola' });
        expect(messageOf(['5'])).toEqual({ kind: 'text', data: '5', asString: true });
        expect(messageOf(['null'])).toEqual({ kind: 'text', data: 'null', asString: true });
        expect(messageOf(['{"id":1}'])).toEqual({ kind: 'text', data: '{"id":1}' });
        expect(messageOf([5])).toEqual({ kind: 'text', data: '5' });
        expect(messageOf([{ id: 1 }])).toEqual({ kind: 'text', data: '{"id":1}' });
        expect(messageOf([null])).toEqual({ kind: 'text', data: 'null' });
        expect(messageOf([new Uint8Array([1, 2])])).toEqual({
            kind: 'binary',
            data: new Uint8Array([1, 2]),
        });
    });

    it('does not hand over the bytes it was given: the frame owns its own copy', () => {
        const bytes = new Uint8Array([1, 2]);
        const message = messageOf([bytes]);

        bytes[0] = 9;

        expect(message.data).toEqual(new Uint8Array([1, 2]));
    });

    it('says an event with no argument carried none, as an empty text', () => {
        expect(messageOf([])).toEqual({ kind: 'text', data: '', args: 0 });
    });

    it('makes several arguments a list of them, and counts them', () => {
        expect(messageOf(['created', { id: 1 }, 3])).toEqual({
            kind: 'text',
            data: '["created",{"id":1},3]',
            args: 3,
        });
    });

    it('names the bytes of a list by their size: the list is text', () => {
        expect(messageOf(['file', new Uint8Array(5)])).toEqual({
            kind: 'text',
            data: '["file","[binary · 5 bytes]"]',
            args: 2,
        });
    });

    it('names bytes by their size at any depth of a value', () => {
        const payload = { file: new Uint8Array(5), parts: [{ raw: new Uint8Array(2) }], ok: true };

        expect(messageOf([payload])).toEqual({
            kind: 'text',
            data: '{"file":"[binary · 5 bytes]","parts":[{"raw":"[binary · 2 bytes]"}],"ok":true}',
        });
        expect(messageOf(['file', { raw: new Uint8Array(3) }])).toEqual({
            kind: 'text',
            data: '["file",{"raw":"[binary · 3 bytes]"}]',
            args: 2,
        });
    });

    it('writes and weighs an argument however deep it nests', () => {
        const args = [JSON.parse(DEEP_JSON) as unknown];
        const message = messageOf(args);

        expect(message.data).toBe(DEEP_JSON);
        expect(arrivedSizeOf(message, args)).toBe(DEEP_JSON.length);
    });

    it('weighs what arrived, the bytes it only names included', () => {
        const args = [{ file: new Uint8Array(1000) }];
        const bytes = new Uint8Array(7);

        expect(arrivedSizeOf(messageOf(args), args)).toBeGreaterThan(1000);
        expect(arrivedSizeOf(messageOf([bytes]), [bytes])).toBe(7);
        expect(arrivedSizeOf(messageOf(['hola']), ['hola'])).toBe(4);
    });
});
