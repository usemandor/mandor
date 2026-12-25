import { buildSchema, type GraphQLSchema } from 'graphql';
import { describe, expect, it } from 'vitest';

import { variablesSchemaOf } from '../../src/editor/variables-schema-of.js';

const SCHEMA = buildSchema(`
    scalar JSON
    enum Order { ASC DESC }
    input Filter { name: String! tags: [String!] order: Order }
    type Query {
        items(
            first: Int
            ratio: Float
            on: Boolean
            name: String
            id: ID
            filter: Filter
            meta: JSON
        ): String
    }
`);

/** The shape the variables must meet, read back as the editor reads it: a JSON document. */
function shapeOf(query: string, chosen?: string, schema: GraphQLSchema | null = SCHEMA): unknown {
    const text = variablesSchemaOf(query, chosen, schema);

    return text === null ? null : JSON.parse(text);
}

describe('the shape the variables of an operation must meet, with the schema of the server', () => {
    it('types the scalars, and lets the nullable ones be null', () => {
        const query =
            'query Q($first: Int, $ratio: Float!, $on: Boolean, $name: String!) { items }';

        expect(shapeOf(query)).toMatchObject({
            additionalProperties: false,
            properties: {
                first: { type: ['integer', 'null'] },
                name: { type: 'string' },
                on: { type: ['boolean', 'null'] },
                ratio: { type: 'number' },
            },
            required: ['ratio', 'name'],
            type: 'object',
        });
    });

    it('types a list by what it holds, and an input by its own fields', () => {
        const query = 'query Q($tags: [String!]!, $filter: Filter!) { items }';

        expect(shapeOf(query)).toMatchObject({
            definitions: {
                Filter: {
                    properties: {
                        name: { type: 'string' },
                        order: { enum: ['ASC', 'DESC', null] },
                        tags: { then: { items: { type: 'string' }, type: ['array', 'null'] } },
                    },
                    required: ['name'],
                },
            },
            properties: {
                filter: { $ref: '#/definitions/Filter' },
                tags: { then: { items: { type: 'string' }, type: 'array' } },
            },
            required: ['tags', 'filter'],
        });
    });

    it('lists the values of an enum', () => {
        expect(shapeOf('query Q($order: Order!) { items }')).toMatchObject({
            properties: { order: { enum: ['ASC', 'DESC'] } },
        });
    });

    /** A variable the document gives a value for is one the person need not write. */
    it('asks for a non-null variable only when the document gives it no default', () => {
        const query = 'query Q($a: Int!, $b: Int! = 5, $c: Int = 1, $d: Int) { items }';

        expect(shapeOf(query)).toMatchObject({ required: ['a'] });
    });

    /** GraphQL reads an integer written for an ID as its string, so a server takes both. */
    it('lets an ID be written as a string or as an integer', () => {
        expect(shapeOf('query Q($id: ID!) { items }')).toMatchObject({
            properties: { id: { type: ['string', 'integer'] } },
        });
    });

    /** What a custom scalar takes is the server's to decide: any JSON value may be it. */
    it('lets a custom scalar take any JSON value', () => {
        expect(shapeOf('query Q($meta: JSON!) { items }')).toMatchObject({
            properties: { meta: { type: ['string', 'number', 'boolean', 'object', 'array'] } },
        });
    });

    it('keeps a variable of a type the schema does not know, with no type to meet', () => {
        const query = 'query Q($ghost: Ghost!, $first: Int) { items }';

        expect(shapeOf(query)).toMatchObject({
            properties: { first: { type: ['integer', 'null'] }, ghost: {} },
            required: ['ghost'],
        });
    });

    it('keeps a variable named like a member of every object, with no type to meet', () => {
        const shape = shapeOf('query Q($toString: Ghost, $valueOf: Int) { items }');

        expect(shape).toMatchObject({ properties: { valueOf: { type: ['integer', 'null'] } } });
        expect(shape).toHaveProperty('properties.toString', {});
    });
});

describe('the shape the variables must meet while the server has no schema', () => {
    it('names the declared variables, and asks for the non-null ones with no default', () => {
        const query = 'query Q($id: ID!, $first: Int, $kept: Int! = 3) { items }';

        expect(shapeOf(query, undefined, null)).toEqual({
            additionalProperties: false,
            properties: { first: {}, id: {}, kept: {} },
            required: ['id'],
            type: 'object',
        });
    });

    it('asks for nothing when every variable may be left out', () => {
        expect(shapeOf('query Q($first: Int) { items }', undefined, null)).toMatchObject({
            required: [],
        });
    });
});

describe('the operation whose variables are read', () => {
    const TWO = 'query A($a: Int!) { items } mutation B($b: String!) { items }';

    it('reads only the variables of the operation that runs', () => {
        expect(shapeOf(TWO, 'B')).toMatchObject({
            properties: { b: { type: 'string' } },
            required: ['b'],
        });
        expect(shapeOf(TWO, 'B')).not.toHaveProperty('properties.a');
        expect(shapeOf(TWO, 'A')).not.toHaveProperty('properties.b');
    });

    it('reads the first named operation when the document has several and none is chosen', () => {
        expect(shapeOf(TWO, undefined)).toMatchObject({ required: ['a'] });
    });

    it('reads the only operation of the document, anonymous or not', () => {
        expect(shapeOf('query ($x: Int!) { items }')).toMatchObject({ required: ['x'] });
    });

    /** The send would name an operation the document no longer has: nothing runs, nothing to check. */
    it('reads nothing of an operation the document does not have', () => {
        expect(shapeOf(TWO, 'Gone')).toBeNull();
        expect(shapeOf('query ($x: Int!) { items }', 'Gone')).toBeNull();
    });

    it('reads nothing of an operation that declares no variables', () => {
        expect(shapeOf('{ items }')).toBeNull();
        expect(shapeOf('query Q { items }', 'Q', null)).toBeNull();
    });

    it('reads nothing of a document that does not parse, or has no operation', () => {
        expect(shapeOf('query Q($a: Int! {')).toBeNull();
        expect(shapeOf('')).toBeNull();
        expect(shapeOf('fragment F on Query { items }')).toBeNull();
    });
});
