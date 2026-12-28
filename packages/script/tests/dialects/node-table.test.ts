import { parse } from 'acorn';
import { describe, expect, it } from 'vitest';

import { byType, listOf, on, type NodeTable } from '../../src/dialects/node-table.js';

const NAMES: NodeTable<[string], string> = new Map([
    on('Identifier', ({ name }, before: string) => `${before}${name}`),
]);

describe('a table chosen by the type of a node', () => {
    it('makes what its entry says of a node of that type, and nothing of another', () => {
        const [statement] = parse('a;', { ecmaVersion: 'latest' }).body;

        expect(statement?.type).toBe('ExpressionStatement');

        if (statement?.type === 'ExpressionStatement') {
            expect(byType(NAMES, statement.expression, '$')).toBe('$a');
            expect(byType(NAMES, statement, '$')).toBeUndefined();
            expect(byType(NAMES, undefined, '$')).toBeUndefined();
        }
    });

    it('gives an entry nothing for a node of a type that is not its own', () => {
        const [, entry] = on('Identifier', ({ name }) => name);

        expect(entry(parse('1;', { ecmaVersion: 'latest' }))).toBeUndefined();
    });

    it('lists what a table of lists says, which is nothing where it has no entry', () => {
        const program = parse('1;', { ecmaVersion: 'latest' });
        const bodies: NodeTable<[], readonly string[]> = new Map([
            on('Program', ({ body }) => body.map(({ type }) => type)),
        ]);

        expect(listOf(bodies, program)).toEqual(['ExpressionStatement']);
        expect(listOf(bodies, program.body[0])).toEqual([]);
        expect(listOf(bodies, null)).toEqual([]);
    });
});
