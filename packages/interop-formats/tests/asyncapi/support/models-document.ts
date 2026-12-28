/**
 * Invented AsyncAPI documents whose models cite one another, in both majors: one message, sent on
 * one channel, promising the payload asked for.
 */

import type { InteropDocument } from '@mandor/interop-core';
import { Ajv, type AnySchemaObject } from 'ajv';

export type Schemas = Record<string, unknown>;

export const MAJORS = ['2.6.0', '3.0.0'] as const;

export type Major = (typeof MAJORS)[number];

export function cite(name: string): { $ref: string } {
    return { $ref: `#/components/schemas/${name}` };
}

type Sent = { message: Record<string, unknown>; schemas: Schemas };

const DOCUMENTS: Record<Major, (sent: Sent) => Record<string, unknown>> = {
    '2.6.0': ({ message, schemas }) => ({
        channels: { room: { publish: { message } } },
        components: { schemas },
    }),
    '3.0.0': ({ message, schemas }) => ({
        channels: { room: { address: 'room', messages: { said: message } } },
        operations: { say: { action: 'send', channel: { $ref: '#/channels/room' } } },
        components: { schemas },
    }),
};

export function contract(major: Major, sent: Sent): string {
    return JSON.stringify({
        asyncapi: major,
        info: { title: 'Invented', version: '1' },
        ...DOCUMENTS[major](sent),
    });
}

/** A model that holds a list of itself. */
export const ONE_ITSELF: Schemas = {
    Node: {
        type: 'object',
        required: ['value'],
        properties: { value: { type: 'string' }, children: { type: 'array', items: cite('Node') } },
    },
};

/** Two models that hold each other. */
export const TWO_EACH_OTHER: Schemas = {
    A: { type: 'object', properties: { name: { type: 'string' }, b: cite('B') } },
    B: { type: 'object', properties: { count: { type: 'integer' }, a: cite('A') } },
};

/** Models in layers, each with two fields of the one below: the ways down double layer by layer. */
export function layered(layers: number): Schemas {
    return Object.fromEntries(
        Array.from({ length: layers }, (_, at): [string, unknown] => {
            const below = at === layers - 1 ? { type: 'string' } : cite(`L${String(at + 1)}`);

            return [`L${String(at)}`, { type: 'object', properties: { a: below, b: below } }];
        }),
    );
}

/** The verdict a schema gives on each value, read with the models it cites by the document. */
export function verdicts(
    schema: AnySchemaObject,
    values: readonly unknown[],
    schemas?: Schemas,
): boolean[] {
    const validates = new Ajv({ strict: false }).compile(
        schemas === undefined ? schema : { ...schema, components: { schemas } },
    );

    return values.map((value) => validates(value) === true);
}

/** The models an import read, as the components that would hold them: by their schemas, parsed. */
export function keptModels({ models = [] }: InteropDocument): Schemas {
    return Object.fromEntries(
        models.map(({ name, schema }): [string, unknown] => [name, JSON.parse(schema)]),
    );
}

/** The verdicts of a stored schema, which calls its models by their bare names. */
export function keptVerdicts(
    stored: unknown,
    models: Schemas,
    values: readonly unknown[],
): boolean[] {
    const pointed = (node: unknown) =>
        JSON.parse(
            JSON.stringify(node).replace(/"\$ref":"([^#"]+)"/g, '"$ref":"#/components/schemas/$1"'),
        ) as AnySchemaObject;

    return verdicts(pointed(stored), values, pointed(models));
}
