import { readFile, stat } from 'node:fs/promises';
import { basename, extname } from 'node:path';

import { schemaFromText, type SchemaRefusal } from '@mandor/graphql';
import type { ErrorCode } from '@mandor/ipc';
import { entityNameSchema } from '@mandor/schema';

import { schemaBytesInForce } from '../limits/limits-in-force.js';
import { GraphqlSchemaRefusedError } from './graphql-schema-refused-error.js';

/** Why a text holds no schema, as the code the window explains it by. */
const CODE_OF_REFUSAL: Record<SchemaRefusal, ErrorCode> = {
    empty: 'graphql-schema-empty',
    'not-json': 'graphql-schema-not-json',
    'no-schema': 'graphql-schema-no-schema',
    invalid: 'graphql-schema-invalid',
};

/** An editor that saves UTF-8 with a mark in front leaves a character no SDL starts with. */
const BYTE_ORDER_MARK = '\uFEFF';

/** What a schema file the user picked gives: the name it goes by, and the SDL it is kept as. */
export type SchemaFile = { name: string; sdl: string };

/**
 * Reads a file the user picked as a GraphQL schema: SDL as it is, or the JSON of an
 * introspection, which is kept as the SDL it prints to. The size is asked before reading, so a
 * file far over the limit is refused without being loaded. The name is the file's without its
 * extension; a file whose name is blank goes by the name it is given.
 */
export async function readSchemaFile(path: string, untitled: string): Promise<SchemaFile> {
    const { size } = await stat(path);
    const stem = basename(path, extname(path));
    const name = entityNameSchema.safeParse(stem).success ? stem : untitled;
    const limit = schemaBytesInForce();

    if (size > limit) {
        throw new GraphqlSchemaRefusedError(
            'graphql-schema-too-large',
            `The schema weighs ${String(size)} bytes, over ${String(limit)}`,
        );
    }

    const text = await readFile(path, 'utf8');
    const read = schemaFromText(text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text);

    if (!read.ok) {
        throw new GraphqlSchemaRefusedError(
            CODE_OF_REFUSAL[read.refusal],
            read.detail ?? read.refusal,
        );
    }

    return { name, sdl: read.sdl };
}
