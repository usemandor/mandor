import { describe, expect, it } from 'vitest';

import { StompDecoder } from '../../src/stomp/stomp-decoder.js';
import { headerOf, type StompFrame } from '../../src/stomp/stomp-frame.js';
import { StompProtocolError } from '../../src/stomp/stomp-protocol-error.js';
import type { StompVersion } from '../../src/stomp/stomp-version.js';
import { utf8Of } from '../../src/stomp/utf8-text.js';

function decoded(
    text: string | Uint8Array,
    version: StompVersion | undefined = '1.2',
    limit = 1_000,
): StompFrame[] {
    const decoder = new StompDecoder(limit);
    const frames: StompFrame[] = [];

    decoder.push(Buffer.from(text));

    for (let frame = decoder.next(version); frame !== undefined; frame = decoder.next(version)) {
        frames.push(frame);
    }

    return frames;
}

function bodies(frames: StompFrame[]): (string | undefined)[] {
    return frames.map((frame) => utf8Of(frame.body));
}

function refusalOf(text: string, version: StompVersion = '1.2', limit = 1_000): unknown {
    try {
        decoded(text, version, limit);
    } catch (error) {
        return error instanceof StompProtocolError ? error.reason : error;
    }

    return undefined;
}

describe('reading frames', () => {
    it('reads the command, the headers untrimmed and the body', () => {
        const [frame] = decoded('MESSAGE\n destination : /q \n\nhola\0');

        expect(frame?.command).toBe('MESSAGE');
        expect(frame?.headers).toEqual([[' destination ', ' /q ']]);
        expect(bodies(decoded('MESSAGE\n\nhola\0'))).toEqual(['hola']);
    });

    it('passes over the beats before, between and after frames', () => {
        const frames = decoded('\n\r\n\nRECEIPT\n\n\0\n\r\n\nRECEIPT\n\n\0\n\n');

        expect(frames.map((frame) => frame.command)).toEqual(['RECEIPT', 'RECEIPT']);
    });

    it('passes over beats that arrive one by one on an emptied queue', () => {
        const decoder = new StompDecoder(1_000);

        for (const chunk of ['\n', '\n', '\r\n', 'RECEIPT\n\n\0', '\n']) {
            decoder.push(Buffer.from(chunk));
        }

        expect(decoder.next('1.2')?.command).toBe('RECEIPT');
        decoder.push(Buffer.from('\n'));
        expect(decoder.next('1.2')).toBeUndefined();
        decoder.push(Buffer.from('\n'));
        expect(decoder.next('1.2')).toBeUndefined();
    });

    it('takes a carriage return as the end of a line only in 1.2 and before a version', () => {
        const text = 'MESSAGE\r\na:b\r\n\r\nx\0';

        expect(decoded(text, '1.2')[0]?.headers).toEqual([['a', 'b']]);
        expect(decoded(text, undefined)[0]?.headers).toEqual([['a', 'b']]);
        expect(refusalOf(text, '1.1')).toBe('protocol');
        expect(decoded('MESSAGE\na:b\r\n\nx\0', '1.0')[0]?.headers).toEqual([['a', 'b\r']]);
    });

    it('keeps repeated headers, the first one counting, and odd names as headers', () => {
        const [frame] = decoded('MESSAGE\na:1\na:2\nconstructor:c\n__proto__:p\n\n\0') as [
            StompFrame,
        ];

        expect(frame.headers).toHaveLength(4);
        expect(headerOf(frame, 'a')).toBe('1');
        expect(headerOf(frame, 'constructor')).toBe('c');
        expect(headerOf(frame, '__proto__')).toBe('p');
        expect(headerOf(frame, 'toString')).toBeUndefined();
    });

    it('unescapes what the version escapes', () => {
        const text = 'MESSAGE\nk\\cey:a\\nb\n\n\0';

        expect(decoded(text, '1.1')[0]?.headers).toEqual([['k:ey', 'a\nb']]);
        expect(decoded(text, '1.0')[0]?.headers).toEqual([['k\\cey', 'a\\nb']]);
    });

    it('reads the bytes content-length announces, NULs included', () => {
        const frames = decoded('MESSAGE\ncontent-length:3\n\na\0b\0RECEIPT\n\n\0');

        expect(bodies(frames)).toEqual(['a\0b', '']);
    });

    it('gives bytes that are no text as they came', () => {
        const [frame] = decoded(
            Buffer.concat([Buffer.from('MESSAGE\n\n'), Buffer.from([0xff, 0xfe, 0])]),
        );

        expect([...(frame?.body ?? [])]).toEqual([0xff, 0xfe]);
        expect(utf8Of(frame?.body ?? new Uint8Array())).toBeUndefined();
    });

    it.each([
        ['an unknown escape', 'MESSAGE\na:\\t\n\n\0'],
        ['a header line with no colon', 'MESSAGE\nnothing\n\n\0'],
        ['a frame that ends inside its headers', 'MESSAGE\na:b\0'],
        ['a content-length that is no number', 'MESSAGE\ncontent-length:-1\n\nx\0'],
        ['a body longer than announced', 'MESSAGE\ncontent-length:1\n\nxy\0'],
        ['what is no STOMP at all', 'HTTP/1.1 400 Bad Request\r\n\r\n'],
    ])('refuses %s', (_case, text) => {
        expect(refusalOf(text)).toBe('protocol');
    });

    /** Before a version is agreed nothing says a broker is on the other end. */
    it.each([
        ['a greeting of another protocol', 'SSH-2.0-OpenSSH\r\n'],
        ['binary with no line', '\u0001\u0002\0'],
        ['a line that is no text', Buffer.from([0xff, 0xfe, 0x0a])],
    ])('takes %s before CONNECTED for no broker at all', (_case, answer) => {
        const decoder = new StompDecoder(1_000);

        decoder.push(Buffer.from(answer));

        expect(() => decoder.next(undefined)).toThrow(
            expect.objectContaining({ reason: 'foreign' }),
        );
    });

    it('refuses a header line that is not UTF-8', () => {
        const bytes = Buffer.concat([Buffer.from('MESSAGE\na:'), Buffer.from([0xff, 0x0a])]);

        expect(() => decoded(bytes)).toThrow('not UTF-8');
    });

    it('refuses a frame past the limit while it arrives, without waiting for its end', () => {
        expect(refusalOf(`MESSAGE\n\n${'x'.repeat(40)}`, '1.2', 32)).toBe('too-large');
        expect(refusalOf(`MESSAGE\na:${'x'.repeat(40)}`, '1.2', 32)).toBe('too-large');
        expect(refusalOf('MESSAGE\ncontent-length:99999999999\n\n', '1.2', 32)).toBe('too-large');
        expect(refusalOf(`MESSAGE\n\n${'x'.repeat(40)}\0`, '1.2', 32)).toBe('too-large');
        expect(refusalOf(`MESSAGE\n\n${'x'.repeat(20)}\0`, '1.2', 32)).toBeUndefined();
    });

    it('counts the limit per frame, not across them', () => {
        const one = `MESSAGE\n\n${'x'.repeat(20)}\0`;

        expect(decoded(one.repeat(5), '1.2', 32)).toHaveLength(5);
    });

    it('waits for the rest of a frame cut anywhere', () => {
        const bytes = Buffer.from('MESSAGE\r\ncontent-length:3\r\nk:año\r\n\r\na\0b\0');
        const decoder = new StompDecoder(1_000);
        const early = [...bytes.subarray(0, -1)].map((byte) => {
            decoder.push(Uint8Array.of(byte));

            return decoder.next('1.2');
        });

        decoder.push(bytes.subarray(-1));

        const frame = decoder.next('1.2');

        expect(early.filter((each) => each !== undefined)).toEqual([]);
        expect(frame && headerOf(frame, 'k')).toBe('año');
        expect(bodies(frame === undefined ? [] : [frame])).toEqual(['a\0b']);
    });
});
