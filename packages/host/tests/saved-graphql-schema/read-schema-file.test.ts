import { mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { MAX_SCHEMA_BYTES } from '@mandor/graphql';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { limitsInForce, setLimitsInForce } from '../../src/limits/limits-in-force.js';
import { GraphqlSchemaRefusedError } from '../../src/saved-graphql-schema/graphql-schema-refused-error.js';
import { readSchemaFile } from '../../src/saved-graphql-schema/read-schema-file.js';

const SDL = 'type Query {\r\n\tping: String  \n}\n';

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-schema-file-'));
});

afterEach(async () => {
    setLimitsInForce(null);
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

async function fileWith(name: string, text: string): Promise<string> {
    const path = join(dir, name);

    await writeFile(path, text);

    return path;
}

describe('reading a schema file the user picked', () => {
    it('keeps the SDL as it came, without the mark an editor puts in front', async () => {
        const path = await fileWith('Tienda.graphqls', `\uFEFF${SDL}`);

        await expect(readSchemaFile(path, 'Sin nombre')).resolves.toEqual({
            name: 'Tienda',
            sdl: SDL,
        });
    });

    it('keeps the JSON of an introspection as the SDL it prints to', async () => {
        const path = await fileWith(
            'api.json',
            JSON.stringify({ data: { __schema: INTROSPECTION } }),
        );
        const read = await readSchemaFile(path, 'Sin nombre');

        expect(read.name).toBe('api');
        expect(read.sdl).toContain('type Query');
    });

    it('goes by the name it is given when the name of the file is blank', async () => {
        const path = await fileWith(' .gql', SDL);

        await expect(readSchemaFile(path, 'Sin nombre')).resolves.toMatchObject({
            name: 'Sin nombre',
        });
    });

    /** Each reason a text holds no schema reaches the window as the code it explains it by. */
    it.each([
        ['vacio.graphql', '   ', 'graphql-schema-empty'],
        ['roto.json', '{"data": ', 'graphql-schema-not-json'],
        ['otro.json', '{"nombre": "x"}', 'graphql-schema-no-schema'],
        ['malo.graphql', 'type Query { a: NoExiste }', 'graphql-schema-invalid'],
    ])('refuses %s with %s', async (name, text, code) => {
        const path = await fileWith(name, text);
        const read = readSchemaFile(path, 'Sin nombre');

        await expect(read).rejects.toBeInstanceOf(GraphqlSchemaRefusedError);
        await expect(read).rejects.toMatchObject({ code });
    });

    it('refuses a file over the limit by its size', async () => {
        const path = await fileWith('enorme.graphql', '');

        await truncate(path, MAX_SCHEMA_BYTES + 1);

        await expect(readSchemaFile(path, 'Sin nombre')).rejects.toMatchObject({
            code: 'graphql-schema-too-large',
        });
    });

    it('reads a file past the shipped size once the limit is raised', async () => {
        const text = `type Query { a: String }\n# ${'x'.repeat(MAX_SCHEMA_BYTES)}\n`;
        const path = await fileWith('grande.graphql', text);

        setLimitsInForce({ ...limitsInForce(), schemaMb: 32 });

        await expect(readSchemaFile(path, 'Sin nombre')).resolves.toMatchObject({
            name: 'grande',
        });
    });
});

/** The least introspection a server answers: one query type with one field. */
const INTROSPECTION = {
    queryType: { name: 'Query' },
    mutationType: null,
    subscriptionType: null,
    directives: [],
    types: [
        {
            kind: 'OBJECT',
            name: 'Query',
            fields: [
                {
                    name: 'ping',
                    args: [],
                    type: { kind: 'SCALAR', name: 'String', ofType: null },
                    isDeprecated: false,
                    deprecationReason: null,
                },
            ],
            interfaces: [],
        },
        { kind: 'SCALAR', name: 'String' },
    ],
};
