import { exactJsonText } from '../format/exact-json-text.js';
import type { InteropModel } from '../ir/interop-document.js';
import { isRecord } from '../ir/is-record.js';

import { pointerOf, type Schema, referencesOf, withReferences } from './schema-walk.js';
import { type Definition, definitionsOf, keyOf, ownerOf } from './local-definitions.js';
import { modelNodes, withModelsAt } from './model-nodes.js';
import { openedBy } from './opened-schema.js';

/** The schema as the document writes it: its definitions gone to components. */
export type Hoisted = ((schema: Schema) => Schema) & {
    /** The schema as a reader of types sees it, the models it calls within reach. */
    opened: (schema: Schema) => Schema;
};

/** A schema written as it came: for whoever writes one with no components to fill. */
export const asWritten: Hoisted = Object.assign(sameSchema, { opened: sameSchema });

function sameSchema(schema: Schema): Schema {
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

/**
 * What has a name among the components: what it says, and how it is written. Each text a
 * definition tells takes a number, the same one in every schema of the document.
 */
type Registry = {
    signatures: Map<string, string>;
    nodes: Map<string, unknown>;
    texts: Map<string, number>;
};

/** What one definition says by itself: the number of its text, and the ones it names. */
type Told = { text: number; named: Set<Told> };

/**
 * A reference inside a schema is read from the top of the document, so a definition a schema
 * carries with it has no address there: it moves to `components/schemas`. Two of one name that
 * say the same are one component; two that say something else keep a name each. A schema with an
 * address of its own (`$id`) reads its references from itself and stays whole.
 *
 * The models of the workspace are the first components, each under its name, and a schema that
 * calls one by it points at that component.
 */
export function schemaComponents(models: readonly InteropModel[] = []): SchemaComponents {
    const registry: Registry = { signatures: new Map(), nodes: new Map(), texts: new Map() };
    const named = modelNodes(models);

    // A definition that asks for the name of a model takes another one.
    for (const name of named.keys()) {
        registry.signatures.set(name, `model:${name}`);
    }

    const pointed = (node: unknown) =>
        isRecord(node) ? withModelsAt(node, named, (name) => `${COMPONENTS}${name}`) : node;
    const written = new Map(
        [...named].map(([name, node]) => [name, isRecord(node) ? moved(node) : node]),
    );

    function moved(schema: Schema): Schema {
        const definitions = definitionsOf(schema);

        if (schema['$id'] !== undefined || definitions.size === 0) {
            return schema;
        }

        const names = namesOf(definitions, registry);
        const address = (owner: Definition) => `${COMPONENTS}${String(names.get(owner))}`;
        const readdressed = (node: Schema) =>
            withReferences(node, (reference) => renamed(definitions, reference, address));

        for (const [definition, name] of names) {
            registry.nodes.set(
                name,
                isRecord(definition.node) ? readdressed(definition.node) : definition.node,
            );
        }

        const root = definitions.get(keyOf([]));

        return root === undefined ? readdressed(schema) : { $ref: address(root) };
    }

    const hoisted: Hoisted = Object.assign((schema: Schema) => pointed(moved(schema)) as Schema, {
        opened: openedBy(named),
    });

    return {
        hoisted,
        components: () =>
            Object.fromEntries(
                [...written, ...registry.nodes].map(([name, node]) => [name, pointed(node)]),
            ),
    };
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
    { signatures, texts }: Registry,
): Map<Definition, string> {
    const names = new Map<Definition, string>();

    for (const [definition, told] of toldOf(definitions, texts)) {
        const signature = signatureOf(told);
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
 * What each definition says by itself, told once however many reach it: the references are told
 * by name, so the same definition reads the same wherever its schema kept it.
 */
function toldOf(
    definitions: ReadonlyMap<string, Definition>,
    texts: Map<string, number>,
): Map<Definition, Told> {
    const told = new Map<Definition, Told>();

    for (const definition of definitions.values()) {
        const text = textOf(definitions, definition);
        const number = texts.get(text) ?? texts.size;

        texts.set(text, number);
        told.set(definition, { text: number, named: new Set() });
    }

    for (const [{ node }, each] of told) {
        const owners = namedBy(definitions, isRecord(node) ? node : {});

        const named = owners.map((owner) => told.get(owner)).filter((other) => other !== undefined);

        each.named = new Set(named);
    }

    return told;
}

/** A definition and its name as one text, its references written by the name they reach. */
function textOf(definitions: ReadonlyMap<string, Definition>, { name, node }: Definition): string {
    const body = isRecord(node)
        ? withReferences(node, (reference) =>
              renamed(definitions, reference, (owner) => `#${owner.name}`),
          )
        : node;

    return canonical([name, body]);
}

/**
 * What a definition says with every other one it reaches, loops included: its own text and, in
 * no order, those of the rest.
 */
function signatureOf(first: Told): string {
    const reached = new Set([first]);

    for (const { named } of reached) {
        for (const each of named) {
            reached.add(each);
        }
    }

    const [own, ...others] = Array.from(reached, ({ text }) => text);

    return [own, ...others.toSorted((one, other) => one - other)].join();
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
    return exactJsonText(sortedKeys(value));
}

function sortedKeys(value: unknown): unknown {
    if (Array.isArray(value)) {
        return value.map(sortedKeys);
    }

    return isRecord(value)
        ? Object.fromEntries(
              Object.entries(value)
                  .toSorted()
                  .map(([key, each]) => [key, sortedKeys(each)]),
          )
        : value;
}
