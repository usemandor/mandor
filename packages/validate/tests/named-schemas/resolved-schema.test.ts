import { beforeAll, describe, expect, it } from 'vitest';

import { compileSchema } from '../../src/compile-schema/compile-schema.js';
import { resolvedSchema } from '../../src/named-schemas/resolved-schema.js';
import { loadSchemaChecker } from '../../src/schema-checker/schema-checker.js';
import { undocumentedFields } from '../../src/undocumented-fields/undocumented-fields.js';
import { validateValue } from '../../src/validate-value/validate-value.js';

/** The paths a value is refused at by a schema resolved against the named ones. */
function refusedAt(text: string, named: Record<string, object>, value: unknown) {
    const models = new Map(Object.entries(named).map(([name, s]) => [name, JSON.stringify(s)]));
    const compiled = compileSchema(resolvedSchema(text, models).text);

    if (!compiled.ok) {
        throw new Error(JSON.stringify(compiled));
    }

    return validateValue(compiled.schema, value)?.map((issue) => issue.path);
}

const PEDIDO = {
    type: 'object',
    properties: { id: { type: 'integer' }, cliente: { $ref: 'Cliente' } },
    required: ['id'],
};

const CLIENTE = {
    type: 'object',
    properties: { nombre: { type: 'string' }, ultimo: { $ref: 'Pedido' } },
};

beforeAll(async () => {
    await loadSchemaChecker();
});

describe('a schema that names others', () => {
    it('checks a value against the schema a name stands for', () => {
        expect(
            refusedAt('{"$ref": "Pedido"}', { Pedido: PEDIDO, Cliente: CLIENTE }, {}),
        ).not.toEqual([]);
    });

    it('follows a cycle through two names as deep as the value goes', () => {
        const value = { id: 1, cliente: { ultimo: { id: 'two' } } };

        expect(
            refusedAt('{"$ref": "Pedido"}', { Pedido: PEDIDO, Cliente: CLIENTE }, value),
        ).toEqual(['/cliente/ultimo/id']);
    });

    it('follows a name that names itself one level down', () => {
        const node = { type: 'object', properties: { hijo: { $ref: 'Nodo' } } };

        expect(refusedAt('{"$ref": "Nodo"}', { Nodo: node }, { hijo: { hijo: 3 } })).toEqual([
            '/hijo/hijo',
        ]);
    });

    it('refuses a name that applies itself to the same value', () => {
        const models = new Map([['A', '{"allOf": [{"$ref": "A"}]}']]);

        expect(compileSchema(resolvedSchema('{"$ref": "A"}', models).text)).toMatchObject({
            ok: false,
        });
    });

    it('holds each schema once however often it is used', () => {
        const models = new Map([['Cliente', JSON.stringify(CLIENTE)]]);
        const text = JSON.stringify({
            properties: { uno: { $ref: 'Cliente' }, dos: { $ref: 'Cliente' } },
        });
        const { text: resolved } = resolvedSchema(text, models);

        expect(resolved.split('"nombre"')).toHaveLength(2);
    });

    it('leaves out the schemas nothing reaches', () => {
        const models = new Map([
            ['Cliente', '{"type": "object"}'],
            ['Otro', '{"title": "unused"}'],
        ]);

        expect(resolvedSchema('{"$ref": "Cliente"}', models).text).not.toContain('unused');
    });

    it('accepts anything where a name names nothing, and says which', () => {
        const text = '{"properties": {"a": {"$ref": "Falta"}, "b": {"type": "string"}}}';
        const resolved = resolvedSchema(text, new Map());

        expect(resolved.unchecked).toEqual([{ name: 'Falta', why: 'missing' }]);
        expect(refusedAt(text, {}, { a: 1, b: 2 })).toEqual(['/b']);
    });

    it('takes a schema that is not JSON as one that cannot be resolved', () => {
        const resolved = resolvedSchema('{"$ref": "Roto"}', new Map([['Roto', '{"type":']]));

        expect(resolved.unchecked).toEqual([{ name: 'Roto', why: 'unreadable' }]);
        expect(compileSchema(resolved.text)).toMatchObject({ ok: true });
    });

    it('keeps the own references of a named schema inside it', () => {
        const lista = {
            $schema: 'https://json-schema.org/draft/2020-12/schema',
            $id: 'https://example.com/lista',
            type: 'array',
            items: { $ref: '#/$defs/fila' },
            $defs: { fila: { type: 'object', properties: { resto: { $ref: '#' } } } },
        };
        const value = { datos: [{ resto: [1] }] };

        expect(
            refusedAt('{"properties": {"datos": {"$ref": "Lista"}}}', { Lista: lista }, value),
        ).toEqual(['/datos/0/resto/0']);
    });

    it('leaves the pointers under an own $id of a named schema as they are written', () => {
        const model = {
            properties: {
                sub: {
                    $id: 'https://example.com/sub',
                    properties: { n: { $ref: '#/$defs/n' } },
                    $defs: { n: { type: 'number' } },
                },
            },
        };

        expect(refusedAt('{"$ref": "M"}', { M: model }, { sub: { n: 'x' } })).toEqual(['/sub/n']);
    });

    it('does not take the definitions the schema already has for a named one', () => {
        const text = JSON.stringify({
            properties: { mio: { $ref: '#/$defs/Cliente' }, suyo: { $ref: 'Cliente' } },
            $defs: { Cliente: { type: 'number' } },
        });

        expect(refusedAt(text, { Cliente: CLIENTE }, { mio: 'a', suyo: 'b' })).toEqual([
            '/mio',
            '/suyo',
        ]);
    });

    it('reads a reference to an $id of the same document as that, not as a name', () => {
        const text = JSON.stringify({
            properties: { a: { $ref: 'interno.json' } },
            $defs: { x: { $id: 'interno.json', type: 'string' } },
        });

        expect(resolvedSchema(text, new Map([['interno.json', '{}']]))).toEqual({
            text,
            unchecked: [],
        });
    });

    it('resolves a name in a draft-07 schema', () => {
        const text = '{"$schema": "http://json-schema.org/draft-07/schema#", "$ref": "Cliente"}';

        expect(refusedAt(text, { Cliente: CLIENTE, Pedido: PEDIDO }, { nombre: 1 })).toEqual([
            '/nombre',
        ]);
    });

    it('lets the fields a named schema documents count as documented', () => {
        const models = new Map([['Cliente', '{"properties": {"nombre": {"type": "string"}}}']]);
        const compiled = compileSchema(resolvedSchema('{"$ref": "Cliente"}', models).text);

        if (!compiled.ok) {
            throw new Error(JSON.stringify(compiled));
        }

        expect(undocumentedFields(compiled.schema, { nombre: 'a', otro: 1 })).toEqual(['/otro']);
    });

    it.each([
        '{"type": "object"}',
        '{"$ref": "#/$defs/a", "$defs": {"a": {}}}',
        '{ // kept as written\n "const": {"$ref": "Cliente"} }',
        '{"$ref":',
        'true',
    ])('hands back the very text %s', (text) => {
        expect(resolvedSchema(text, new Map([['Cliente', '{}']]))).toEqual({
            text,
            unchecked: [],
        });
    });
});

describe('a named schema that is no object', () => {
    it('is kept as written among the definitions', () => {
        const { text } = resolvedSchema('{"$ref":"Any"}', new Map([['Any', 'true']]));

        expect(JSON.parse(text)).toEqual({
            $ref: 'mandor://model/Any/',
            $defs: { Any: { $id: 'mandor://model/Any/', allOf: [true] } },
        });
    });
});
