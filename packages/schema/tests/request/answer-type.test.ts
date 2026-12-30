import { describe, expect, it } from 'vitest';

import { arrivedType, exampleType, isJsonType, typeAsked } from '../../src/request/answer-type.js';
import type { ResponseExample } from '../../src/request/request-example.js';

function example(fields: Partial<ResponseExample> = {}): ResponseExample {
    return { name: 'OK', status: '200', contentType: '', body: '', ...fields };
}

describe('the type of an answer and of its example', () => {
    it('takes the header of an example before its field, bare and in one case', () => {
        const headers = [{ name: 'Content-Type', value: 'Application/XML; charset=utf-8' }];

        expect(exampleType(example({ contentType: 'application/json', headers }))).toBe(
            'application/xml',
        );
        expect(exampleType(example({ contentType: 'text/CSV' }))).toBe('text/csv');
    });

    it('reads no type from an answer without a body', () => {
        const headers: [string, string][] = [['content-type', 'text/csv; header=present']];
        const sizes = { transferredBytes: 0, bodyBytes: 3, decoded: false };
        const body = { kind: 'inline' as const, encoding: 'utf8' as const, text: 'x,y' };

        expect(arrivedType({ headers, sizes, body })).toBe('text/csv');
        expect(arrivedType({ headers, sizes, body: null })).toBeUndefined();
        expect(arrivedType({ headers, sizes: { ...sizes, bodyBytes: 0 }, body })).toBeUndefined();
    });

    it('counts JSON, its suffixes and wildcards as read as JSON', () => {
        expect(['application/json', 'application/hal+json', '*/*'].every(isJsonType)).toBe(true);
        expect(['application/xml', 'text/plain'].some(isJsonType)).toBe(false);
    });

    it('asks nothing of an example that promises no body, else what it declares', () => {
        expect(typeAsked(example({ contentType: 'text/csv' }))).toBeUndefined();
        expect(typeAsked(example({ schema: '{}' }))?.admits('application/json')).toBe(true);
        expect(typeAsked(example({ body: 'a,b' }))).toBeUndefined();
        expect(typeAsked(example({ body: 'x', contentType: 'text/*' }))?.admits('text/csv')).toBe(
            true,
        );
    });
});
