import { describe, expect, it } from 'vitest';

import { cameWith, headerCame, wentWith } from './support/change-tests.js';

function changeOf(was: unknown, now: unknown) {
    return { path: 'x', was, now };
}

describe('wentWith and cameWith', () => {
    it('look at the entry that went, or at the one that came, by one of its fields', () => {
        const socketio = { transport: 'socketio' };

        expect(wentWith('transport', 'socketio')(changeOf(socketio, undefined))).toBe(true);
        expect(wentWith('transport', 'graphql')(changeOf(socketio, undefined))).toBe(false);
        expect(cameWith('transport', 'socketio')(changeOf(undefined, socketio))).toBe(true);
        expect(cameWith('transport', 'socketio')(changeOf(socketio, undefined))).toBe(false);
    });

    it('take a side that is no entry as one that holds nothing', () => {
        expect(wentWith('kind', 'message')(changeOf('message', undefined))).toBe(false);
        expect(cameWith('kind', 'message')(changeOf(undefined, ['kind', 'message']))).toBe(false);
    });
});

describe('headerCame', () => {
    it('finds the header in one row that came, or among a list of them, whatever its case', () => {
        const came = headerCame('content-type');
        const type = { name: 'content-TYPE', value: 'text/csv' };

        expect(came(changeOf(undefined, type))).toBe(true);
        expect(came(changeOf([], [{ name: 'X-Id', value: '1' }, type]))).toBe(true);
    });

    it('finds nothing in what holds no such header, or no row at all', () => {
        const came = headerCame('set-cookie');
        const cookie = { name: 'Set-Cookie', value: 'a=1' };

        expect(came(changeOf(undefined, { name: 'X-Id', value: '1' }))).toBe(false);
        expect(came(changeOf(undefined, []))).toBe(false);
        expect(came(changeOf(cookie, undefined))).toBe(false);
        expect(came(changeOf(undefined, 'Set-Cookie'))).toBe(false);
    });
});
