import { describe, expect, it } from 'vitest';

import type { Variable } from '@mandor/schema';

import { documentOver, documentOverVariables } from '../../src/import/document-over.js';

function variable(name: string, value: string, secret = false): Variable {
    return { name, value, enabled: true, secret };
}

describe('documentOverVariables', () => {
    it('takes the value of the document, keeps what it does not name and adds the new', () => {
        expect(
            documentOverVariables(
                [variable('host', 'mine'), variable('own', '1')],
                [variable('new', '2'), variable('host', 'theirs')],
            ),
        ).toEqual([variable('host', 'theirs'), variable('own', '1'), variable('new', '2')]);
    });

    it('never touches a variable that is secret on either side', () => {
        expect(
            documentOverVariables(
                [variable('token', '', true), variable('key', 'clear')],
                [variable('token', 'theirs'), variable('key', '', true)],
            ),
        ).toEqual([variable('token', '', true), variable('key', 'clear')]);
    });
});

describe('documentOver', () => {
    function name(line: { key: string }): string {
        return line.key;
    }

    it('puts every line of a name the document brings where the first of theirs was', () => {
        expect(
            documentOver(
                [{ key: 'a' }, { key: 'b' }, { key: 'a' }],
                [{ key: 'a' }, { key: 'a' }, { key: 'c' }],
                name,
            ),
        ).toEqual([{ key: 'a' }, { key: 'a' }, { key: 'b' }, { key: 'c' }]);
    });
});
