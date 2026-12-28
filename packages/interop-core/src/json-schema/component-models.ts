import { fitsFileName, isModelName, modelFileName } from '@mandor/schema';

import type { InteropModel } from '../ir/interop-document.js';
import { isRecord } from '../ir/is-record.js';

import { recordAt } from './node-access.js';
import { COMPONENTS } from './schema-components.js';
import { pointerOf, referencesOf, type Schema, stepText } from './schema-walk.js';
import { selfContained } from './self-contained.js';

/** The schemas of the `components` of a document as models, and how its schemas call them. */
export type ComponentModels = {
    /** One per schema, in the order the document writes them. */
    models: () => InteropModel[];
    /** A schema that resolves on its own, calling each schema of `components` by its model. */
    closed: (schema: Schema) => Schema;
    /**
     * A schema as the document wrote it, calling each schema of `components` by its model; none
     * when it calls none.
     */
    calling: (schema: unknown) => string | undefined;
};

/** The longest name kept of one too long for a file, with room for a number after it. */
const KEPT_LENGTH = 200;

/** The nearest name a model can take to the one a document gives. */
function takable(name: string): string {
    const letters = name.replaceAll(/[^\w.-]/g, '_').replace(/^\./, '_');
    const kept = fitsFileName(modelFileName(letters)) ? letters : letters.slice(0, KEPT_LENGTH);

    // What is left to refuse is an empty name and the name of a device.
    return isModelName(kept) ? kept : `${kept}_`;
}

/** The name itself, or with the first number no other model took; two that differ in case are one. */
function freeName(wanted: string, taken: ReadonlySet<string>): string {
    let name = wanted;

    for (let count = 2; taken.has(name.toLowerCase()); count += 1) {
        name = `${wanted}-${String(count)}`;
    }

    return name;
}

/** The name each schema takes: those a model can take keep theirs, whatever the others become. */
function namesOf(keys: readonly string[]): Map<string, string> {
    const taken = new Set<string>();
    const names = new Map<string, string>();
    const asWritten = keys.toSorted(
        (one, other) => Number(!isModelName(one)) - Number(!isModelName(other)),
    );

    for (const key of asWritten) {
        const name = freeName(takable(key), taken);

        taken.add(name.toLowerCase());
        names.set(key, name);
    }

    return names;
}

/** Where a reference of a schema of `components` points inside that same schema; none elsewhere. */
function insideItself(reference: string, key: string): string | undefined {
    const [components, schemas, owner, ...inside] = pointerOf(reference) ?? [];
    const own = components === 'components' && schemas === 'schemas' && owner === key;

    return own && inside.length > 0 ? ['#', ...inside.map(stepText)].join('/') : undefined;
}

/** The key of the schema a reference names whole: by its pointer, or by itself in a mapping. */
function namedKey(reference: string): string {
    const steps = pointerOf(reference);
    const [components, schemas, key, ...inside] = steps ?? [];
    const whole = components === 'components' && schemas === 'schemas' && inside.length === 0;

    if (steps === undefined) {
        return reference;
    }

    return whole ? (key ?? '') : '';
}

/** The models of `declared`: each schema of its `components` that `isModel` takes. */
export function componentModels(
    declared: Record<string, unknown>,
    isModel: (schema: unknown) => boolean = () => true,
): ComponentModels {
    const schemas = Object.entries(recordAt(recordAt(declared, 'components'), 'schemas'));
    const written = schemas.filter(([, said]) => isModel(said));
    const names = namesOf(written.map(([key]) => key));
    const called = (reference: string) => names.get(namedKey(reference));
    const closed = (schema: Schema, answer = called) => selfContained(schema, declared, answer);
    const text = (schema: Schema, answer = called) =>
        JSON.stringify(closed(schema, answer), null, 2);
    // A schema of its own address reads its pointers from itself already.
    const own = (schema: Schema, key: string) =>
        schema['$id'] === undefined
            ? text(schema, (reference) => insideItself(reference, key) ?? called(reference))
            : text(schema);

    // A pointer deeper into a schema reaches its model too.
    const reachesOne = (reference: string) =>
        called(reference) !== undefined ||
        (reference.startsWith(COMPONENTS) && names.has(pointerOf(reference)?.[2] ?? ''));

    return {
        closed: (schema) => closed(schema),
        models: () =>
            written.map(([key, said]) => ({
                name: names.get(key) ?? key,
                ...(names.get(key) !== key && { key }),
                // A schema may be a bare yes or no; anything else that is no object says nothing.
                schema: isRecord(said)
                    ? own(said, key)
                    : JSON.stringify(said === false ? false : {}),
            })),
        calling: (schema) =>
            isRecord(schema) && referencesOf(schema).some(reachesOne) ? text(schema) : undefined,
    };
}
