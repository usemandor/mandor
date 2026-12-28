import { describe, expect, it } from 'vitest';

import { detailLossesOf, type LostDetails } from '../../src/workspace/unkept-details.js';

/** A format with no field for the type or the cookies of an answer, which writes them as headers. */
const AS_HEADERS: LostDetails = {
    exampleCookiesUnsaid: 'exampleCookiesAsHeaders',
    exampleTypeUnsaid: 'exampleTypeAsHeader',
};

function notesOf(example: Record<string, unknown>): unknown[] {
    return detailLossesOf({ examples: [example] }, AS_HEADERS);
}

const COOKIE = { name: 'sid', value: '1', httpOnly: false, secure: false };

describe('the type and the cookies of an example that its headers do not say', () => {
    it('tells a type no kind of body says alone, when the headers do not say it', () => {
        expect(notesOf({ contentType: 'application/problem+json' })).toEqual([
            'exampleTypeAsHeader',
        ]);
        expect(
            notesOf({
                contentType: 'application/problem+json',
                headers: [['content-TYPE', 'application/problem+json']],
            }),
        ).toEqual([]);
    });

    it('tells nothing of a type a kind of body says, or of no type', () => {
        expect(notesOf({ contentType: 'application/json' })).toEqual([]);
        expect(notesOf({ contentType: 'text/plain' })).toEqual([]);
        expect(notesOf({ contentType: '' })).toEqual([]);
    });

    it('tells a cookie no Set-Cookie header of the example reads as, whole', () => {
        expect(notesOf({ cookies: [COOKIE] })).toEqual(['exampleCookiesAsHeaders']);
        expect(notesOf({ cookies: [COOKIE], headers: [['Set-Cookie', 'otra=2; Path=/']] })).toEqual(
            ['exampleCookiesAsHeaders'],
        );
        expect(notesOf({ cookies: [COOKIE], headers: [['set-cookie', ' sid=1']] })).toEqual([]);
    });

    /** A line that names the cookie and says what has no field, or less, gives another one back. */
    it.each(['sid=1; Max-Age=60', 'sid=9', 'sid=1; Path=/'])(
        'tells the cookie that %s names but does not read as',
        (line) => {
            expect(notesOf({ cookies: [COOKIE], headers: [['Set-Cookie', line]] })).toEqual([
                'exampleCookiesAsHeaders',
            ]);
        },
    );

    it('reads headers that are no pair as saying nothing', () => {
        expect(notesOf({ cookies: [COOKIE], headers: ['torcido', ['Set-Cookie']] })).toEqual([
            'exampleCookiesAsHeaders',
        ]);
    });

    it('reads a header written as a row the same as one written as a pair', () => {
        const headers = [{ name: 'Set-Cookie', value: 'sid=1' }];

        expect(notesOf({ cookies: [COOKIE], headers })).toEqual([]);
    });
});
