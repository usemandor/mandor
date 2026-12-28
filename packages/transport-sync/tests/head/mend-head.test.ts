import { describe, expect, it } from 'vitest';

import { mendHead } from '../../src/head/mend-head.js';

function mended(...lines: string[]): { head: string; received: string[] } | undefined {
    const written = mendHead(Buffer.from(['HTTP/1.1 200 OK', ...lines, '', ''].join('\r\n')));

    return (
        written && {
            head: written.head.toString().split('\r\n').slice(1, -2).join('|'),
            received: written.received.map(String),
        }
    );
}

describe('a head made readable', () => {
    it.each([
        [['Content-Length: 2', 'Set-Cookie: a=1', 'Set-Cookie: a=1']],
        [['X-Empty:', 'X-Blank:  two  ', 'no colon here']],
        [['Transfer-Encoding: gzip', 'Content-Length: 2']],
        [['Content-Length: 3', 'Content-Length: 4']],
        [[' starts blank: 1']],
        [['X-Nul: a\0b']],
    ])('leaves %j as it is', (lines) => {
        expect(mended(...lines)).toBeUndefined();
    });

    it('drops every length when the body comes in chunks, and shows them', () => {
        expect(mended('Content-Length: 9', 'Transfer-Encoding: gzip, Chunked')).toEqual({
            head: 'Transfer-Encoding: gzip, Chunked',
            received: ['Content-Length', '9', 'Transfer-Encoding', 'gzip, Chunked'],
        });
    });

    it('keeps one of the lengths that say the same', () => {
        expect(mended('Content-Length: 3', 'Content-Length:3 ')?.head).toBe('Content-Length: 3');
    });

    it('joins a folded header and drops the blank before a colon', () => {
        expect(mended('X-A \t: uno', '\tdos', '  tres', 'bare')).toEqual({
            head: 'X-A: uno dos tres|bare',
            received: ['X-A', 'uno dos tres'],
        });
    });

    it('hands a control character over as a blank and shows it as it came', () => {
        expect(mended('X-A: a\x01b\x7f')).toEqual({
            head: 'X-A: a b ',
            received: ['X-A', 'a\x01b\x7f'],
        });
    });
});
