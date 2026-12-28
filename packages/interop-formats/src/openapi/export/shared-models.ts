import {
    mapSubschemas,
    referencesOf,
    type Schema,
    withReferences,
    COMPONENTS,
    freeName,
    isRecord,
} from '@mandor/interop-core';

import { signatures } from './model-signatures.js';
import { hasAddress, labelOf, modelTitle, titleName } from './model-titles.js';
import { mapSchemaSlots, type MapSlot, type Paths } from './schema-slots.js';

type Signature = (node: unknown) => number;

type Found = { title: string; count: number };

/** The component each shared model goes under, and the components that change their name. */
type Names = { shared: Map<number, string>; renames: Map<string, string> };

/** The components there are, how each is told apart and which ones nothing may change. */
type Components = {
    components: Readonly<Schema>;
    idOf: Signature;
    fixed: ReadonlySet<string>;
};

/**
 * A model somebody titled and wrote in several places is one component, and each place points at
 * it. Two of one title that say something else keep a name each; what is written once stays where
 * it is. A component of `fixed` is a model of the workspace: it keeps its name and what it says.
 */
export function sharedModels(
    paths: Paths,
    components: Readonly<Schema>,
    fixed: ReadonlySet<string> = new Set(),
): { paths: Paths; schemas: Schema } {
    const idOf = signatures(components);
    const found = inlineModels(paths, components, idOf);

    return rewritten(paths, components, idOf, {
        ...namesOf(found, { components, idOf, fixed }),
        fixed,
    });
}

/** The titled models written where they are used, each with how many places write it. */
function inlineModels(
    paths: Paths,
    components: Readonly<Schema>,
    idOf: Signature,
): Map<number, Found> {
    const defined = new Set(Object.values(components).map(idOf));
    const found = new Map<number, Found>();

    function under(node: unknown): void {
        if (!isRecord(node)) {
            return;
        }

        mapSubschemas(node, (child, at) => {
            visit(child, labelOf(at));

            return child;
        });
    }

    /** What is inside a model already met is part of it, and is not counted again. */
    function visit(node: unknown, label: string | undefined): void {
        if (!isRecord(node) || hasAddress(node)) {
            return;
        }

        const title = modelTitle(node, label);

        if (title === undefined) {
            under(node);

            return;
        }

        const id = idOf(node);
        const known = found.get(id);

        found.set(id, { title, count: (known?.count ?? 0) + 1 });

        if (known === undefined && !defined.has(id)) {
            under(node);
        }
    }

    Object.values(components).forEach(under);
    mapSchemaSlots(paths, (schema, label) => {
        visit(schema, label);

        return schema;
    });

    return found;
}

/**
 * The name of each model that goes to the components: that of its title, unless another model has
 * it. A component that already says it takes that name too.
 */
function namesOf(
    found: ReadonlyMap<number, Found>,
    { components, idOf, fixed }: Components,
): Names {
    const taken = new Map(Object.entries(components).map(([name, node]) => [name, idOf(node)]));
    const names: Names = { shared: new Map(), renames: new Map() };

    for (const [id, { title, count }] of found) {
        const held = Object.keys(components).filter((name) => idOf(components[name]) === id);

        const model = held.find((each) => fixed.has(each));

        if (model !== undefined) {
            names.shared.set(id, model);
        }

        if (model !== undefined || (held.length === 0 && count < 2)) {
            continue;
        }

        const name = freeName(titleName(title), id, taken);
        const [first] = held;

        taken.set(name, id);
        names.shared.set(id, name);

        if (first !== undefined && !held.includes(name)) {
            names.renames.set(first, name);
        }
    }

    return names;
}

/** The document with each shared model in the components and pointed at from where it was. */
function rewritten(
    paths: Paths,
    components: Readonly<Schema>,
    idOf: Signature,
    { shared, renames, fixed }: Names & { fixed: ReadonlySet<string> },
): { paths: Paths; schemas: Schema } {
    const made: Schema = {};
    const pointed = pointedInto(paths, components);
    const renamed = renaming(renames);

    function under(node: Schema): Schema {
        return mapSubschemas(node, (child, at) => written(child, labelOf(at)));
    }

    function written(node: unknown, label: string | undefined): unknown {
        if (!isRecord(node) || hasAddress(node)) {
            return node;
        }

        const name = modelTitle(node, label) === undefined ? undefined : shared.get(idOf(node));

        if (name === undefined) {
            return under(node);
        }

        if (!Object.hasOwn(components, name) && !Object.hasOwn(made, name)) {
            made[name] = under(node);
        }

        return { $ref: COMPONENTS + name };
    }

    const slot: MapSlot = (schema, label) => {
        const node = written(schema, label);

        return isRecord(node) && !hasAddress(node) ? withReferences(node, renamed) : node;
    };

    const kept = Object.entries(components).map(([name, node]) => {
        const whole = fixed.has(name) || pointed.has(name);
        const inside = isRecord(node) && !whole ? under(node) : node;

        return [renames.get(name) ?? name, inside] as const;
    });
    const rootsWritten = mapSchemaSlots(paths, slot);
    const schemas = [...kept, ...Object.entries(made)].map(([name, node]) => [
        name,
        // The definitions a model carries are part of what it says.
        isRecord(node) ? withReferences(node, renamed, fixed.has(name) ? [] : undefined) : node,
    ]);

    return { paths: rootsWritten, schemas: Object.fromEntries(schemas) as Schema };
}

/** The components a reference reads something inside of: that inside stays as it is. */
function pointedInto(paths: Paths, components: Readonly<Schema>): Set<string> {
    const references = Object.values(components).flatMap(referencesOf);

    mapSchemaSlots(paths, (schema) => {
        references.push(...referencesOf(schema));

        return schema;
    });

    return new Set(
        references.flatMap((reference) => {
            const [name = '', ...inside] = reference.slice(COMPONENTS.length).split('/');

            return reference.startsWith(COMPONENTS) && inside.length > 0 ? [name] : [];
        }),
    );
}

/** A reference to a component that changed its name; a mapping may write that name alone. */
function renaming(renames: ReadonlyMap<string, string>): (reference: string) => string {
    return (reference) => {
        const whole = reference.startsWith(COMPONENTS) ? reference : COMPONENTS + reference;
        const [name = '', ...inside] = whole.slice(COMPONENTS.length).split('/');
        const next = renames.get(name);

        return next === undefined ? reference : [COMPONENTS + next, ...inside].join('/');
    };
}
