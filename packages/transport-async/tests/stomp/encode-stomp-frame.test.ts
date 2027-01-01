import { describe, expect, it } from 'vitest';

import { UnsendableValueError } from '../../src/client/unsendable-value-error.js';
import { encodeStompFrame, type OutgoingStompFrame } from '../../src/stomp/encode-stomp-frame.js';
import type { StompVersion } from '../../src/stomp/stomp-version.js';

function frame(part: Partial<OutgoingStompFrame>): OutgoingStompFrame {
    return { command: 'SEND', headers: [], body: new Uint8Array(), ...part };
}

function written(part: Partial<OutgoingStompFrame>, version: StompVersion | undefined): string {
    return Buffer.from(encodeStompFrame(frame(part), version)).toString('utf8');
}

describe('writing a frame', () => {
    it('writes the command, the headers in order, a blank line, the body and a NUL', () => {
        const headers = [
            ['destination', '/queue/a'],
            ['x', ' spaced '],
            ['x', 'second'],
        ] as const;

        expect(written({ headers, body: Buffer.from('hola') }, '1.2')).toBe(
            'SEND\ndestination:/queue/a\nx: spaced \nx:second\n\nhola\0',
        );
    });

    it('leaves a text body without content-length', () => {
        expect(written({ body: Buffer.from('año') }, '1.2')).toBe('SEND\n\naño\0');
    });

    it('counts bytes, not characters, when the caller asks for the length', () => {
        const headers = [
            ['content-length', '99'],
            ['a', 'b'],
        ] as const;

        expect(written({ headers, body: Buffer.from('año') }, '1.2')).toBe(
            'SEND\na:b\ncontent-length:4\n\naño\0',
        );
    });

    it('always counts a binary body, one with a NUL and one that is not UTF-8', () => {
        expect(written({ body: Buffer.from('ab'), binary: true }, '1.2')).toBe(
            'SEND\ncontent-length:2\n\nab\0',
        );
        expect(written({ body: Buffer.from([0x61, 0, 0x62]) }, '1.2')).toBe(
            'SEND\ncontent-length:3\n\na\0b\0',
        );
        expect([...encodeStompFrame(frame({ body: Buffer.from([0xff]) }), '1.2')]).toEqual([
            ...Buffer.from('SEND\ncontent-length:1\n\n'),
            0xff,
            0,
        ]);
    });

    it('escapes header names and values as the version does', () => {
        const headers = [['a:b', 'c\nd\re\\f']] as const;

        expect(written({ headers }, '1.2')).toBe('SEND\na\\cb:c\\nd\\re\\\\f\n\n\0');
        expect(written({ headers }, '1.1')).toBe('SEND\na\\cb:c\\nd\re\\\\f\n\n\0');
    });

    it('writes a greeting as written, colons in values included', () => {
        const headers = [['passcode', 'a:b\\n']] as const;

        expect(written({ command: 'CONNECT', headers }, undefined)).toBe(
            'CONNECT\npasscode:a:b\\n\n\n\0',
        );
    });

    it.each([
        ['CONNECT', undefined, ['a', 'x\ny']],
        ['CONNECT', undefined, ['a', 'x\ry']],
        ['CONNECT', undefined, ['a:b', 'x']],
        ['SEND', '1.0', ['a', 'x\ny']],
        ['SEND', '1.0', ['a:b', 'x']],
        ['SEND', '1.2', ['a', 'x\0y']],
    ] as const)('refuses what a %s header cannot hold in %s: %j', (command, version, header) => {
        expect(() => written({ command, headers: [header] }, version)).toThrow(
            UnsendableValueError,
        );
    });
});
