import { buildSchema, graphqlSync } from 'graphql';
import { beforeAll, describe, expect, it } from 'vitest';

import { compileSchema, loadSchemaChecker, validateValue } from '@mandor/validate';

import { variablesSchemaOf } from '../../src/editor/variables-schema-of.js';

const SCHEMA = buildSchema(`
    scalar Fecha
    enum E { A B }
    input In {
        id: ID
        f: Fecha
        n: Int
        e: E
        hijo: In
        l: [In!]
        req: Int! = 3
    }
    input Uno @oneOf { a: Int b: Int }
    type Query {
        q(
            id: ID, f: Fecha, n: Int, x: Float, b: Boolean, s: String, e: E, i: In, l: [Int],
            ll: [[Int!]], li: [In], lid: [ID], lf: [Fecha], u: Uno, nn: Int!
        ): Int
    }
`);

/** Argument, the type of its variable, and the values written for it. */
const CASES: [string, string, unknown[]][] = [
    ['id', 'ID', [null, 'a', 1]],
    ['f', 'Fecha', [null, 'x', 1, {}, []]],
    ['n', 'Int', [null, 1, 1.5, 'a', 3e9, -2147483648, 2147483648]],
    ['x', 'Float', [null, 1, 1.5, 1e100]],
    ['b', 'Boolean', [null, true]],
    ['s', 'String', [null, 'a', 1]],
    ['e', 'E', [null, 'A', 'Z']],
    [
        'i',
        'In',
        [
            null,
            {},
            { id: null, f: null, n: null, e: null, hijo: null, l: null },
            { hijo: { id: 1 } },
            { hijo: { n: 'a' } },
            { l: [{ id: 1 }] },
            { l: { id: 1 } },
            { l: [null] },
            { zz: 1 },
            { req: null },
            { req: 1 },
        ],
    ],
    ['l', '[Int]', [null, [], [1, null], 5, ['a'], 'a']],
    ['l', '[Int]!', [null, 5, [null]]],
    ['ll', '[[Int!]]', [null, [[1]], [null], [1], 1, [[null]]]],
    ['li', '[In]', [[null], [{ id: 1 }], { id: 1 }, { zz: 1 }]],
    ['lid', '[ID]', [[null], ['a', 1], 'a']],
    ['lf', '[Fecha]', [[null], [1, 'a'], 'x']],
    ['u', 'Uno', [null, { a: 1 }, { a: 1, b: 2 }, {}, { a: null }, { c: 1 }]],
    ['nn', 'Int!', [1, null]],
];

/** Whether the editor marks the value, and whether the server refuses it, for one case. */
function verdictsOf(argument: string, type: string, value: unknown): [boolean, boolean] {
    const rest = argument === 'nn' ? '' : ', nn: 1';
    const query = `query X($v: ${type}) { q(${argument}: $v${rest}) }`;
    const compiled = compileSchema(variablesSchemaOf(query, undefined, SCHEMA) ?? '');

    if (!compiled.ok) {
        throw new Error(`the schema of ${type} does not compile`);
    }

    const marked = validateValue(compiled.schema, { v: value })?.length !== 0;
    const refused = graphqlSync({ schema: SCHEMA, source: query, variableValues: { v: value } });

    return [marked, (refused.errors?.length ?? 0) > 0];
}

beforeAll(async () => {
    await loadSchemaChecker();
});

describe('the variables the editor marks against those the server refuses', () => {
    it.each(
        CASES.flatMap(([argument, type, values]) =>
            values.map((value) => [type, JSON.stringify(value), argument, value] as const),
        ),
    )('agrees on %s given %s', (type, _text, argument, value) => {
        const [marked, refused] = verdictsOf(argument, type, value);

        expect(marked).toBe(refused);
    });
});
