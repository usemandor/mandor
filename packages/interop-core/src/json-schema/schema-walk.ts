import { isRecord } from '../ir/is-record.js';

import { asRecord } from './node-access.js';

export type Schema = Record<string, unknown>;

/** The keywords of JSON Schema whose value is one schema, a list of them or one per name. */
const SINGLE = new Set([
    'additionalItems',
    'additionalProperties',
    'contains',
    'contentSchema',
    'else',
    'if',
    'items',
    'not',
    'propertyNames',
    'then',
    'unevaluatedItems',
    'unevaluatedProperties',
]);
const LISTS = new Set(['allOf', 'anyOf', 'items', 'oneOf', 'prefixItems']);
const NAMED = new Set([
    '$defs',
    'definitions',
    'dependencies',
    'dependentSchemas',
    'patternProperties',
    'properties',
]);

/** Where the definitions of a schema hang, under the newer key and the older one. */
export const DEFINITION_KEYS = ['$defs', 'definitions'];

type MapSchema = (schema: unknown, at: readonly string[]) => unknown;

/**
 * A schema with each schema right under it replaced by what `map` answers for it, told where it
 * hangs. Everything else is data and stays as it is: a `$ref` inside a default or an example is
 * no reference.
 */
export function mapSubschemas(node: Schema, map: MapSchema): Schema {
    return Object.fromEntries(
        Object.entries(node).map(([key, value]) => [key, mapKeyword(key, value, map)]),
    );
}

function mapKeyword(key: string, value: unknown, map: MapSchema): unknown {
    if (Array.isArray(value)) {
        return LISTS.has(key) ? value.map((each, at) => map(each, [key, String(at)])) : value;
    }

    if (NAMED.has(key) && isRecord(value)) {
        return Object.fromEntries(
            Object.entries(value).map(([name, each]) => [name, map(each, [key, name])]),
        );
    }

    return SINGLE.has(key) ? map(value, [key]) : value;
}

/** Every reference a schema makes, at any depth, those of a discriminator included. */
export function referencesOf(node: unknown): string[] {
    if (!isRecord(node)) {
        return [];
    }

    const found = [node['$ref'], ...Object.values(mappingOf(node))].filter(
        (reference) => typeof reference === 'string',
    );

    mapSubschemas(node, (child) => {
        found.push(...referencesOf(child));

        return child;
    });

    return found;
}

/**
 * The schema without its definitions, each reference written as `rename` says. What `dropped`
 * names no key for stays, its references written the same way.
 */
export function withReferences(
    node: Schema,
    rename: (reference: string) => string,
    dropped: readonly string[] = DEFINITION_KEYS,
): Schema {
    const mapped = mapSubschemas(node, (child) =>
        isRecord(child) ? withReferences(child, rename, dropped) : child,
    );
    const kept = Object.fromEntries(
        Object.entries(mapped).filter(([key]) => !dropped.includes(key)),
    );
    const reference = node['$ref'];
    const mapping = Object.entries(mappingOf(node));
    const discriminator = asRecord(kept['discriminator']);

    return {
        ...kept,
        ...(typeof reference === 'string' && { $ref: rename(reference) }),
        ...(mapping.length > 0 && {
            discriminator: {
                ...discriminator,
                mapping: Object.fromEntries(
                    mapping.map(([name, value]) => [name, rename(String(value))]),
                ),
            },
        }),
    };
}

function mappingOf(node: Schema): Schema {
    const discriminator = node['discriminator'];
    const mapping = isRecord(discriminator) ? discriminator['mapping'] : undefined;

    return isRecord(mapping) ? mapping : {};
}

/** The steps of a reference into the same document; none when it is not a pointer of one. */
export function pointerOf(reference: string): string[] | undefined {
    if (reference !== '#' && !reference.startsWith('#/')) {
        return undefined;
    }

    return reference
        .split('/')
        .slice(1)
        .map((step) => decodedStep(step));
}

function decodedStep(step: string): string {
    return percentDecoded(step).replaceAll('~1', '/').replaceAll('~0', '~');
}

/** A `%` that starts no escape is a character of the name. */
function percentDecoded(step: string): string {
    // Most names have none, and a large contract decodes its steps by the hundred thousand.
    if (!step.includes('%')) {
        return step;
    }

    try {
        return decodeURIComponent(step);
    } catch {
        return step;
    }
}

/** A step of a pointer, written so that it reads back as the same name. */
export function stepText(name: string): string {
    return name.replaceAll('~', '~0').replaceAll('/', '~1');
}
