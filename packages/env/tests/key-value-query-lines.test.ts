import type { RequestLine } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import type { KeyValueLine } from '../src/components/key-value/key-value-line.js';
import { requestLinesOf } from '../src/components/key-value/key-value-request.js';

function line(id: string, name: string, value = ''): KeyValueLine {
    return { disabled: false, id, name, value };
}

function requestLine(key: string, value: string, extra: Partial<RequestLine> = {}): RequestLine {
    return { enabled: true, key, value, ...extra };
}

describe('the lines of a table of the query', () => {
    const asQuery = { bareWhenNew: true };

    it('marks a new name with nothing after it as written with no equals sign', () => {
        const made = requestLinesOf([line('0', 'wsdl'), line('1', 'a', '1')], [], asQuery);

        expect(made).toEqual([requestLine('wsdl', '', { bare: true }), requestLine('a', '1')]);
    });

    it('takes the mark away with a value, which emptied again keeps its sign', () => {
        const bare = requestLine('wsdl', '', { bare: true });
        const written = requestLinesOf([line('0', 'wsdl', '1')], [bare], asQuery);

        expect(written).toEqual([requestLine('wsdl', '1')]);
        expect(requestLinesOf([line('0', 'wsdl')], written, asQuery)).toEqual([
            requestLine('wsdl', ''),
        ]);
    });

    it('leaves a row read from a file as it was, and marks no other table', () => {
        const signed = requestLine('a', '');

        expect(requestLinesOf([line('0', 'b')], [signed], asQuery)).toEqual([requestLine('b', '')]);
        expect(requestLinesOf([line('0', 'b')], [])).toEqual([requestLine('b', '')]);
    });
});
