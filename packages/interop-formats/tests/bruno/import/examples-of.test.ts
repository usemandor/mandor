import type { RequestItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import type { BrunoExample, BrunoRow } from '../../../src/bruno/document/bruno-tree.js';
import { examplesOf } from '../../../src/bruno/import/examples-of.js';

function headerRow(name: string, value: string): BrunoRow {
    return { name, value, description: '', disabled: false };
}

const PARENT: RequestItem = {
    name: 'Pide',
    method: 'GET',
    url: 'https://x/a',
    query: [],
    headers: [],
    pathParams: [],
    body: { type: 'none' },
    examples: [],
    settings: {},
};

function example(parts: Partial<BrunoExample>): BrunoExample {
    return {
        name: 'Ok',
        description: '',
        status: '200',
        headers: [],
        bodyType: 'json',
        body: '{}',
        request: undefined,
        ...parts,
    };
}

function examplesFrom(parts: Partial<BrunoExample>) {
    return examplesOf([example(parts)], PARENT).examples;
}

describe('the examples of a request of Bruno', () => {
    it('takes the type from the kind of body when the headers do not say it', () => {
        expect(examplesFrom({})).toEqual([
            { name: 'Ok', status: '200', contentType: 'application/json', body: '{}' },
        ]);
        expect(examplesFrom({ bodyType: 'raro' })[0]?.contentType).toBe('');
    });

    /** The headers are what the server answered: the type is read from them, and none is taken away. */
    it('takes the media type from the headers, and keeps every header as it came', () => {
        const type = headerRow('Content-Type', 'Text/CSV; charset=utf-8');
        const other = headerRow('x-a', '1');

        expect(examplesFrom({ headers: [type, other] })[0]).toEqual({
            name: 'Ok',
            status: '200',
            contentType: 'text/csv',
            body: '{}',
            headers: [
                { name: 'Content-Type', value: 'Text/CSV; charset=utf-8' },
                { name: 'x-a', value: '1' },
            ],
        });
    });

    it('takes the type from the kind of body when the header of the type is blank', () => {
        expect(examplesFrom({ headers: [headerRow('Content-Type', ' ')] })[0]?.contentType).toBe(
            'application/json',
        );
    });

    it('reads the headers that set a cookie as the cookies of the answer, and keeps them', () => {
        const answer = examplesFrom({
            headers: [
                headerRow('Set-Cookie', 'sid=abc; Path=/; HttpOnly; Secure; SameSite=Lax'),
                headerRow('x-a', '1'),
                headerRow('Set-Cookie', 'raro'),
            ],
        })[0];

        expect(answer?.cookies).toEqual([
            { name: 'sid', value: 'abc', path: '/', httpOnly: true, secure: true, sameSite: 'lax' },
        ]);
        expect(answer?.headers).toEqual([
            { name: 'Set-Cookie', value: 'sid=abc; Path=/; HttpOnly; Secure; SameSite=Lax' },
            { name: 'x-a', value: '1' },
            { name: 'Set-Cookie', value: 'raro' },
        ]);
    });

    it('names by its status one with no name, and has a status when none is said', () => {
        expect(examplesFrom({ name: '' })[0]?.name).toBe('200');
        expect(examplesFrom({ status: '' })[0]?.status).toBe('default');
    });

    it('keeps of the request what it changes, and nothing when it changes nothing', () => {
        const request = {
            url: 'https://x/a',
            headers: [],
            params: [],
            pathParams: [],
            body: undefined,
        };

        expect(examplesFrom({ request })[0]?.request).toBeUndefined();
        expect(
            examplesFrom({
                description: 'Otra',
                request: { ...request, url: 'https://x/a?q=1' },
            })[0]?.request,
        ).toEqual({
            query: [{ key: 'q', value: '1', enabled: true }],
            description: 'Otra',
        });
    });
});
