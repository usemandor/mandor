import { describe, expect, it } from 'vitest';

import { keptHeaderNotices } from '../../src/curl/curl-kept-headers.js';
import { parsedOf, row } from './parsed-of.js';

const NONE = { type: 'none' } as const;

function kept(subject: string) {
    return { code: 'headerKept', subject };
}

describe('a header curl is told to leave out', () => {
    it.each(['User-Agent', 'accept', 'Accept-Encoding', 'Cache-Control', 'Host', 'Connection'])(
        'is named when the send lays %s by itself',
        (name) => {
            expect(keptHeaderNotices([name], [], NONE)).toEqual([kept(name)]);
        },
    );

    it('says nothing of one nobody would send', () => {
        expect(keptHeaderNotices(['Expect', 'X-Trace'], [], NONE)).toEqual([]);
    });

    it('says nothing when the command writes that header after all, and names it once', () => {
        expect(keptHeaderNotices(['Accept'], [row('accept', 'text/xml')], NONE)).toEqual([]);
        expect(keptHeaderNotices(['Accept', 'ACCEPT'], [row('Accept', '')], NONE)).toEqual([
            kept('Accept'),
        ]);
    });
});

describe('the headers a pasted curl removes', () => {
    it.each([
        ['an empty -A', "-A ''", [row('User-Agent', '')], 'User-Agent'],
        ['a -H with nothing after the colon', "-H 'User-Agent:'", [], 'User-Agent'],
        ['a -H over its -A', "-A tool -H 'user-agent:'", [], 'user-agent'],
        ['a -H over what --json adds', "--json 1 -H 'Accept:'", undefined, 'Accept'],
    ])('names what %s leaves out', (_name, options, headers, subject) => {
        const { request, notices } = parsedOf(`curl h.test ${options}`);

        expect(notices).toEqual([kept(subject)]);
        expect(request.headers).toEqual(headers ?? [row('Content-Type', 'application/json')]);
    });

    it.each([
        ['an empty -e', "-e ''"],
        ['a -e that only asks to follow', "-e ';auto'"],
        ['a -H over -e', "-e https://r.test -H 'Referer:'"],
        ['a -H over -b', "-b a=1 -H 'Cookie:'"],
        ['a -H over -r', "-r 0-1 -H 'Range:'"],
    ])('sends none of it, and says nothing, after %s', (_name, options) => {
        const { request, notices } = parsedOf(`curl h.test ${options}`);

        expect(request.headers).toEqual([]);
        expect(notices).toEqual([]);
    });

    it('keeps the user agent of the last -A, which is the one curl reads', () => {
        expect(parsedOf("curl h.test -A '' -A tool").notices).toEqual([]);
    });
});

// A body of a type implies its content type: only a file body can go out with none.
describe('the content type a pasted curl removes', () => {
    it.each([
        ['data', "-d a=1 -H 'Content-Type:'"],
        ['plain text', "-d 'a b' -H 'Content-Type:'"],
        ['a --json', "--json '{}' -H 'Content-Type:'"],
        ['a form', "-F a=1 -H 'Content-Type:'"],
    ])('is named with %s, which Mandor types by itself', (_name, options) => {
        const { notices } = parsedOf(`curl h.test ${options}`);

        expect(notices).toEqual([kept('Content-Type')]);
    });

    it('is not written for a file body, which goes out with none', () => {
        const { request, notices } = parsedOf(
            "curl h.test --data-binary @d.bin -H 'Content-Type:'",
        );

        expect(request.headers).toEqual([]);
        expect(notices).toEqual([{ code: 'dataFileCopy', subject: 'd.bin' }]);
    });

    it('says nothing where there is no body to type', () => {
        expect(parsedOf("curl h.test -H 'Content-Type:' -H 'Content-Length:'").notices).toEqual([]);
    });

    it('names the length too, which the send counts by itself', () => {
        expect(parsedOf("curl h.test -d x=1 -H 'Content-Length:'").notices).toEqual([
            kept('Content-Length'),
        ]);
    });
});
