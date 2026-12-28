// `resolved-schema.ts`: every model is a resource of its own, so what it wrote against its own
// top, its ids and its anchors goes on meaning what it meant on its own.
import { beforeAll, describe, expect, it } from 'vitest';

import { compileSchema } from '../../src/compile-schema/compile-schema.js';
import { instanceSuggestionsAt } from '../../src/instance-assist/instance-assist.js';
import { resolvedSchema } from '../../src/named-schemas/resolved-schema.js';
import { loadSchemaChecker } from '../../src/schema-checker/schema-checker.js';
import { loadSchemaToValue } from '../../src/schema-to-value/load-schema-to-value.js';
import { schemaToValue } from '../../src/schema-to-value/schema-to-value.js';
import { undocumentedFields } from '../../src/undocumented-fields/undocumented-fields.js';
import { validateValue } from '../../src/validate-value/validate-value.js';

type Models = Record<string, unknown>;

function resolved(schema: unknown, models: Models): string {
    const written = Object.entries(models).map(
        ([name, value]) => [name, JSON.stringify(value)] as const,
    );

    return resolvedSchema(JSON.stringify(schema), new Map(written)).text;
}

function compiled(schema: unknown, models: Models) {
    const result = compileSchema(resolved(schema, models));

    if (!result.ok) {
        throw new Error(JSON.stringify(result));
    }

    return result.schema;
}

/** The paths a value is refused at. */
function refusedAt(schema: unknown, models: Models, value: unknown) {
    return validateValue(compiled(schema, models), value)?.map((issue) => issue.path);
}

const PEDIDO = { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] };

function draftUri(name: string): string {
    return `http://json-schema.org/${name}/schema#`;
}

beforeAll(async () => {
    await loadSchemaChecker();
    await loadSchemaToValue();
});

describe('a model called from inside a subschema with its own $id', () => {
    it('is reached', () => {
        const schema = {
            properties: {
                a: { $id: 'https://x.com/sub', properties: { p: { $ref: 'Pedido' } } },
            },
        };
        const models = { Pedido: PEDIDO };

        expect(refusedAt(schema, models, { a: { p: { id: 1 } } })).toEqual([]);
        expect(refusedAt(schema, models, { a: { p: { id: 'z' } } })).toEqual(['/a/p/id']);
    });

    it('is reached from a model too, whose own pointers stay in that subschema', () => {
        const models = {
            Pedido: PEDIDO,
            Q: {
                properties: {
                    a: {
                        $id: 'https://x.com/sub',
                        $defs: { z: { type: 'string' } },
                        properties: { p: { $ref: 'Pedido' }, q: { $ref: '#/$defs/z' } },
                    },
                },
            },
        };

        expect(refusedAt({ $ref: 'Q' }, models, { a: { p: { id: 1 }, q: 's' } })).toEqual([]);
        expect(refusedAt({ $ref: 'Q' }, models, { a: { p: { id: 'z' }, q: 1 } })).toEqual([
            '/a/p/id',
            '/a/q',
        ]);
    });
});

describe('the ids and anchors of a model', () => {
    it.each([
        ['absolute', 'https://x.com/q', 'https://x.com/q#/$defs/z'],
        ['relative', 'q.json', 'q.json#/$defs/z'],
    ])('cites itself by its own %s $id', (_, $id, cite) => {
        const Q = {
            $id,
            $defs: { z: { type: 'string' } },
            properties: { a: { $ref: '#/$defs/z' }, b: { $ref: cite } },
        };

        expect(refusedAt({ $ref: 'Q' }, { Q }, { a: 's', b: 's' })).toEqual([]);
        expect(refusedAt({ $ref: 'Q' }, { Q }, { a: 1, b: 1 })).toEqual(['/a', '/b']);
    });

    it('keeps two anchors of one name apart', () => {
        const model = (type: string) => ({
            $defs: { x: { $anchor: 't', type } },
            properties: { v: { $ref: '#t' } },
        });
        const schema = { properties: { a: { $ref: 'A' }, b: { $ref: 'B' } } };
        const models = { A: model('integer'), B: model('string') };

        expect(refusedAt(schema, models, { a: { v: 1 }, b: { v: 's' } })).toEqual([]);
        expect(refusedAt(schema, models, { a: { v: 's' }, b: { v: 1 } })).toEqual(['/a/v', '/b/v']);
    });

    it.each([
        ['another model', { $id: 'https://x.com/root' }],
        ['the schema itself', { $id: 'https://x.com/q' }],
    ])('holds when its $id is also the one of %s', (_, root) => {
        const model = (type: string) => ({
            $id: 'https://x.com/q',
            $defs: { z: { type } },
            properties: { n: { $ref: 'https://x.com/q#/$defs/z' } },
        });
        const schema = { ...root, properties: { a: { $ref: 'A' }, b: { $ref: 'B' } } };
        const models = { A: model('integer'), B: model('string') };

        expect(refusedAt(schema, models, { a: { n: 1 }, b: { n: 's' } })).toEqual([]);
        expect(refusedAt(schema, models, { a: { n: 's' }, b: { n: 1 } })).toEqual(['/a/n', '/b/n']);
    });

    it('reads the reference a draft-07 model writes at its top', () => {
        const schema = { $schema: draftUri('draft-07'), properties: { p: { $ref: 'Q' } } };
        const Q = { $ref: '#/definitions/x', definitions: { x: { type: 'integer' } } };

        expect(refusedAt(schema, { Q }, { p: 1 })).toEqual([]);
        expect(refusedAt(schema, { Q }, { p: 'a' })).toEqual(['/p']);
    });

    it('is reached from a draft-04 schema', () => {
        const schema = { $schema: draftUri('draft-04'), properties: { p: { $ref: 'Q' } } };
        const Q = {
            id: 'https://x.com/q',
            properties: { self: { $ref: '#' }, n: { type: 'integer' } },
        };

        expect(refusedAt(schema, { Q }, { p: { self: { n: 'a' } } })).toEqual(['/p/self/n']);
    });

    it.each([true, false])('takes a model that only says %s', (says) => {
        expect(refusedAt({ $ref: 'Q' }, { Q: says }, 1)).toHaveLength(says ? 0 : 1);
    });
});

describe('what reads a schema, on one that calls models', () => {
    const VARIANT = {
        oneOf: [{ $ref: '#/$defs/c' }, { $ref: '#/$defs/d' }],
        $defs: {
            c: { properties: { k: { const: 'c' }, x: {} }, required: ['k'] },
            d: { properties: { k: { const: 'd' }, y: {} }, required: ['k'] },
        },
    };

    it('finds the fields no variant of the model documents', () => {
        const schema = compiled({ $ref: 'V' }, { V: VARIANT });

        expect(undocumentedFields(schema, { k: 'c', x: 1, y: 2 })).toEqual(['/y']);
    });

    it('offers the values the model writes behind its own pointers', () => {
        const text = resolved(
            { $ref: 'Q' },
            { Q: { properties: { a: { $ref: '#/$defs/z' } }, $defs: { z: { enum: ['uno'] } } } },
        );

        expect(instanceSuggestionsAt(text, '{"a": ""}', 7)).toMatchObject([{ label: '"uno"' }]);
    });

    it('draws a value out of the models', () => {
        const text = resolved(
            { type: 'object', properties: { p: { $ref: 'Q' } }, required: ['p'] },
            {
                Q: {
                    type: 'object',
                    properties: { n: { $ref: '#/$defs/n' } },
                    required: ['n'],
                    $defs: { n: { const: 7 } },
                },
            },
        );

        expect(JSON.parse(schemaToValue(text, { seed: 1 }))).toEqual({ p: { n: 7 } });
    });

    it('still refuses a model that applies itself by a pointer of its own', () => {
        const text = resolved(
            { $ref: 'A' },
            { A: { allOf: [{ $ref: '#/$defs/b' }], $defs: { b: { $ref: '#' } } } },
        );

        expect(compileSchema(text)).toMatchObject({
            ok: false,
            message: expect.stringContaining('refers to itself') as string,
        });
    });
});

describe('what a person is told', () => {
    function messagesOf(model: unknown, value: unknown) {
        const result = compileSchema(resolved({ $ref: 'Pedido' }, { Pedido: model }));
        const issues = result.ok ? (validateValue(result.schema, value) ?? []) : [];

        return JSON.stringify(result.ok ? issues : result);
    }

    it.each([
        ['a pointer to nothing', { properties: { a: { $ref: '#/$defs/nada' } } }],
        ['a file it does not have', { properties: { a: { $ref: 'otro/x.json' } } }],
        ['the same in draft-07', { properties: { a: { allOf: [{ $ref: '#/nada' }] } } }],
    ])('names the model, never the address it was given, for %s', (_, model) => {
        const told = messagesOf(model, { a: 1 });

        expect(told).toContain('Pedido');
        expect(told).not.toContain('mandor:');
    });
});
