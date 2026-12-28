import { describe, expect, it } from 'vitest';

import { readHead } from '../../src/head/read-head.js';

function read(text: string): string | undefined {
    return readHead(Buffer.from(text, 'latin1'))?.through.toString('latin1');
}

const OK = 'HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok';

describe('what the parser is handed of an answer', () => {
    it('is the very bytes of a sound answer, not a copy', () => {
        const bytes = Buffer.from(OK);

        expect(readHead(bytes)).toEqual({ through: bytes });
        expect(readHead(bytes)?.through).toBe(bytes);
    });

    it.each(['', 'HT', 'HTTP/1.1 200 OK\r\n', 'HTTP/1.1 200 OK\r\nA: b\r\n'])(
        'waits for the rest of the head of %j',
        (text) => {
            expect(read(text)).toBeUndefined();
        },
    );

    it.each(['220 smtp.example ready\r\n', 'hello', '\x05\x00'])('takes %j as it comes', (text) => {
        expect(read(text)).toBe(text);
    });

    it.each([
        'HTTP/1.1 100 Continue\r\n\r\n',
        'HTTP/1.0 100\r\n\r\n',
        'HTTP/1.1 100 Continue\n\n',
        'HTTP/1.1 100 Continue\r\nA: b\r\n\r\nHTTP/1.1 100 Continue\r\n\r\n',
    ])('reads past %j', (interim) => {
        expect(read(interim + OK)).toBe(OK);
        expect(read(interim)).toBeUndefined();
    });

    it.each([
        'HTTP/1.1 102 Processing\r\n\r\n',
        'HTTP/1.1 103 Early Hints\r\n\r\n',
        'HTTP/1.1 1000 No\r\n\r\n',
    ])('leaves %j to the parser', (head) => {
        expect(read(head + OK)).toBe(head + OK);
    });
});

describe('the head of a careless server', () => {
    it('is handed over mended, with its body and the headers as they came', () => {
        const head = readHead(Buffer.from('HTTP/1.1 200 OK\nA : b\n\nbody'));

        expect(head?.through.toString()).toBe('HTTP/1.1 200 OK\r\nA: b\r\n\r\nbody');
        expect(head?.received?.map(String)).toEqual(['A', 'b']);
    });
});
