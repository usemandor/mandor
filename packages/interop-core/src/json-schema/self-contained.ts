import { isRecord } from '../ir/is-record.js';

import { asRecord } from './node-access.js';
import { targetOf } from './reference-loops.js';
import {
    DEFINITION_KEYS,
    pointerOf,
    type Schema,
    stepText,
    withReferences,
} from './schema-walk.js';

/** Whether the steps of a reference of a schema lead somewhere in the schema itself. */
function leadsInside(schema: Schema, steps: readonly string[]): boolean {
    let node: unknown = schema;

    for (const step of steps) {
        node = isRecord(node) || Array.isArray(node) ? Reflect.get(node, step) : undefined;
    }

    return node !== undefined;
}

/** Adds the name of every definition a node holds, at any depth, and answers with them all. */
function collectNames(
    node: unknown,
    names = new Set<string>(),
    seen = new Set<unknown>(),
): Set<string> {
    if (typeof node !== 'object' || node === null || seen.has(node)) {
        return names;
    }

    seen.add(node);

    for (const [key, value] of Object.entries(node)) {
        const defined = DEFINITION_KEYS.includes(key) ? Object.keys(asRecord(value)) : [];

        for (const name of defined) {
            names.add(name);
        }

        collectNames(value, names, seen);
    }

    return names;
}

const namesByDocument = new WeakMap<Schema, Set<string>>();

/** The names no new definition may take: a document is walked for them once. */
function namesTaken(schema: Schema, declared: Schema): Set<string> {
    const written = namesByDocument.get(declared) ?? collectNames(declared);

    namesByDocument.set(declared, written);

    return collectNames(schema, new Set(written));
}

/** The name itself, or with the first number that makes it one nobody has. */
function freeName(wanted: string, taken: ReadonlySet<string>): string {
    let name = wanted;

    for (let count = 2; taken.has(name); count += 1) {
        name = `${wanted}_${String(count)}`;
    }

    return name;
}

/**
 * A schema that resolves on its own. A model it still cites by its place in the document, as one
 * that holds itself or is too large to write out, goes with it as a definition, under a name no
 * definition has at any depth, so that no name says two things in one schema. Each is taken as
 * the document wrote it, so it goes once, however many others cite it. A reference `called` answers
 * for is written as it says, and what it leads to stays where it is.
 */
export function selfContained(
    schema: Schema,
    declared: Schema,
    called: (reference: string) => string | undefined = () => undefined,
): Schema {
    let taken: Set<string> | undefined;
    const names = new Map<string, string>();
    const renamed = new Set<string>();

    /** Where a reference leads from here on: the definition it got, or where it already led. */
    function placed(reference: string): string {
        const elsewhere = called(reference);

        if (elsewhere !== undefined) {
            if (elsewhere !== reference) {
                renamed.add(reference);
            }

            return elsewhere;
        }

        const known = names.get(reference);

        if (known !== undefined) {
            return `#/$defs/${stepText(known)}`;
        }

        const steps = pointerOf(reference) ?? [];
        const last = steps.at(-1);
        const nowhere = Object.keys(targetOf(reference, declared)).length === 0;

        if (last === undefined || nowhere || leadsInside(schema, steps)) {
            return reference;
        }

        taken ??= namesTaken(schema, declared);

        const name = freeName(last, taken);

        taken.add(name);
        names.set(reference, name);

        return `#/$defs/${stepText(name)}`;
    }

    const written = withReferences(schema, placed, []);
    const added: [string, Schema][] = [];

    // A definition may cite models nobody has asked for yet: the map grows while it is walked.
    for (const [reference, name] of names) {
        added.push([name, withReferences(targetOf(reference, declared), placed, [])]);
    }

    if (added.length === 0) {
        return renamed.size === 0 ? schema : written;
    }

    return {
        ...written,
        $defs: { ...asRecord(written['$defs']), ...Object.fromEntries(added) },
    };
}

/**
 * The text an example keeps of a followed schema; none when the schema is empty or holds a loop
 * that no text can tell, which says nothing rather than fail the import.
 */
export function followedSchemaText(
    schema: Schema,
    declared: Schema = {},
    indent?: number,
): string | undefined {
    if (Object.keys(schema).length === 0) {
        return undefined;
    }

    try {
        return JSON.stringify(selfContained(schema, declared), null, indent);
    } catch {
        return undefined;
    }
}
