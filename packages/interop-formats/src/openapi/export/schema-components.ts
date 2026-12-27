import { isRecord } from '@mandor/interop-core';

import { pointerOf, type Schema, referencesOf, withReferences } from '../document/schema-walk.js';
import { type Definition, definitionsOf, keyOf, ownerOf } from './local-definitions.js';

/** The schema as the document writes it: its definitions gone to components. */
export type Hoisted = (schema: Schema) => Schema;

/** A schema written as it came: for whoever writes one with no components to fill. */
export function asWritten(schema: Schema): Schema {
    return schema;
}

/** The `components/schemas` of one document, filled as its schemas are written. */
export type SchemaComponents = {
    hoisted: Hoisted;
    components: () => Record<string, unknown>;
};

export const COMPONENTS = '#/components/schemas/';

/** The characters the name of a component may hold. */
const UNNAMEABLE = /[^a-zA-Z0-9._-]/gu;

/** What has a name among the components: what it says, and how it is written. */
type Registry = { signatures: Map<string, string>; nodes: Map<string, unknown> };

/**
 * A reference inside a schema is read from the top of the document, so a definition a schema
 * carries with it has no address there: it moves to `components/schemas`. Two of one name that
 * say the same are one component; two that say something else keep a name each. A schema with an
 * address of its own (`$id`) reads its references from itself and stays whole.
 */
export function schemaComponents(): SchemaComponents {
    const registry: Registry = { signatures: new Map(), nodes: new Map() };

    function hoisted(schema: Schema): Schema {
        const definitions = definitionsOf(schema);

        if (schema['$id'] !== undefined || definitions.size === 0) {
            return schema;
        }

        const names = namesOf(definitions, registry.signatures);
        const address = (owner: Definition) => COMPONENTS + (names.get(owner) ?? owner.name);
        const written = (node: Schema) =>
            withReferences(node, (reference) => renamed(definitions, reference, address));

        for (const [definition, name] of names) {
            registry.nodes.set(
                name,
                isRecord(definition.node) ? written(definition.node) : definition.node,
            );
        }

        const root = definitions.get(keyOf([]));

        return root === undefined ? written(schema) : { $ref: address(root) };
    }

    return { hoisted, components: () => Object.fromEntries(registry.nodes) };
}

/** A reference with the part that leads to a definition written as `address` says it. */
function renamed(
    definitions: ReadonlyMap<string, Definition>,
    reference: string,
    address: (owner: Definition) => string,
): string {
    const target = pointerOf(reference);
    const owner = target === undefined ? undefined : ownerOf(definitions, target);

    if (target === undefined || owner === undefined) {
        return reference;
    }

    const rest = target.slice(owner.at.length);

    return rest.length === 0 ? address(owner) : `${address(owner)}/${keyOf(rest)}`;
}

/** The name each definition takes among the components, its own unless another said otherwise. */
function namesOf(
    definitions: ReadonlyMap<string, Definition>,
    signatures: Map<string, string>,
): Map<Definition, string> {
    const names = new Map<Definition, string>();

    for (const definition of definitions.values()) {
        const signature = signatureOf(definitions, definition);
        const name = freeName(definition.name, signature, signatures);

        signatures.set(name, signature);
        names.set(definition, name);
    }

    return names;
}

/** The name a model takes: the one it wants, or that one with the first number nobody else has. */
export function freeName<Signature>(
    wanted: string,
    signature: Signature,
    signatures: ReadonlyMap<string, Signature>,
): string {
    const base = wanted.replace(UNNAMEABLE, '_') || 'Schema';
    let counter = 1;
    let name = base;

    while ((signatures.get(name) ?? signature) !== signature) {
        counter += 1;
        name = `${base}${String(counter)}`;
    }

    return name;
}

/**
 * What a definition says, with every other one it reaches: the references are told by name, so
 * the same definition reads the same wherever its schema kept it, loops included.
 */
function signatureOf(definitions: ReadonlyMap<string, Definition>, first: Definition): string {
    const reached = new Set([first]);
    const told: string[] = [];

    for (const definition of reached) {
        const own: Schema = isRecord(definition.node) ? definition.node : {};
        const body = withReferences(own, (reference) =>
            renamed(definitions, reference, (owner) => `#${owner.name}`),
        );

        told.push(canonical([definition.name, isRecord(definition.node) ? body : definition.node]));

        for (const owner of namedBy(definitions, own)) {
            reached.add(owner);
        }
    }

    const [own = '', ...others] = told;

    return canonical([own, others.toSorted()]);
}

/**
 * The definitions a schema names. What the ones under it name is theirs to tell: only what it
 * says itself counts.
 */
function namedBy(definitions: ReadonlyMap<string, Definition>, node: Schema): Definition[] {
    return referencesOf(withReferences(node, (kept) => kept)).flatMap((reference) => {
        const target = pointerOf(reference);
        const owner = target === undefined ? undefined : ownerOf(definitions, target);

        return owner === undefined ? [] : [owner];
    });
}

/** A value as text that does not depend on the order its keys were written in. */
export function canonical(value: unknown): string {
    return JSON.stringify(value, (_key, each: unknown) =>
        isRecord(each) ? Object.fromEntries(Object.entries(each).toSorted()) : each,
    );
}
