import { segmentOf } from '../schema-places/schema-places.js';
import { schemaEntriesOf } from '../schema-strictness/schema-spots.js';
import { isRecord } from '../validate-value/schema-issue.js';

import { addressOf, draftOf, idKeyOf } from './schema-draft.js';

type Schema = Record<string, unknown>;

/**
 * A part of a document with an address of its own, or the document itself: what it writes as a
 * pointer or an anchor counts from here.
 */
type Resource = { schema: Schema; base: string; pointer: string };

/** Where one object of a document sits: its pointer from the top, and the resource around it. */
type Placed = { resource: Resource; pointer: string; named: boolean };

type Reading = {
    idKey: '$id' | 'id';
    placed: Map<object, Placed>;
    addresses: Map<string, Resource>;
};

/** The resource an object starts by declaring an address, under the one it sits in. */
function startedBy(
    node: Schema,
    { resource, pointer }: Placed,
    reading: Reading,
): Resource | undefined {
    const base = addressOf(node[reading.idKey], resource.base);

    if (base === undefined) {
        return undefined;
    }

    const started = { schema: node, base, pointer };

    if (!reading.addresses.has(base)) {
        reading.addresses.set(base, started);
    }

    return started;
}

/** Places every object under a value; what a data keyword holds is no schema and is left out. */
function place(value: unknown, at: Placed, reading: Reading): void {
    if (Array.isArray(value)) {
        value.forEach((each, index) => {
            place(
                each,
                { ...at, pointer: `${at.pointer}/${String(index)}`, named: false },
                reading,
            );
        });

        return;
    }

    if (!isRecord(value)) {
        return;
    }

    // A record read by name holds names, and `$id` among them is one more.
    const started = at.named ? undefined : startedBy(value, at, reading);
    const here = { ...at, resource: started ?? at.resource };

    reading.placed.set(value, here);

    for (const entry of schemaEntriesOf(value, at.named)) {
        if (!entry.data) {
            const pointer = `${here.pointer}/${segmentOf(entry.key)}`;

            place(entry.value, { resource: here.resource, pointer, named: entry.named }, reading);
        }
    }
}

/** One token of a JSON Pointer, as the key it names. */
function unescaped(token: string): string {
    try {
        return decodeURIComponent(token).replaceAll('~1', '/').replaceAll('~0', '~');
    } catch {
        return token;
    }
}

function stepInto(at: unknown, token: string): unknown {
    if (Array.isArray(at)) {
        return (at as unknown[])[Number(token)];
    }

    return isRecord(at) ? at[token] : undefined;
}

/** What a pointer reaches from a schema, as schemas: one, a list of them, or none. */
function pointed(from: Schema, fragment: string): Schema[] {
    const reached = fragment.split('/').slice(1).map(unescaped).reduce<unknown>(stepInto, from);

    return (Array.isArray(reached) ? (reached as unknown[]) : [reached]).filter(isRecord);
}

/** The schemas of a resource that declare an anchor; those of a resource inside are its own. */
function anchored(resource: Resource, name: string, reading: Reading): Schema[] {
    return [...reading.placed]
        .filter(([, placed]) => placed.resource === resource)
        .map(([schema]) => schema as Schema)
        .filter((schema) => schema['$anchor'] === name || schema['$dynamicAnchor'] === name);
}

/** The schemas a reference written in a resource reaches, inside the document only. */
function reached(reference: string, from: Resource, reading: Reading): Schema[] {
    const [uri = '', fragment = ''] = reference.split('#');
    const resource = uri === '' ? from : reading.addresses.get(String(addressOf(uri, from.base)));

    if (resource === undefined) {
        return [];
    }

    return fragment === '' || fragment.startsWith('/')
        ? pointed(resource.schema, fragment)
        : anchored(resource, fragment, reading);
}

/** How the references of a document reach its parts, each read from where it is written. */
export type Resources = {
    /** The schemas a reference written in `from` reaches. */
    targetsOf(from: object, reference: unknown): Schema[];
    /** The reference that reaches a part, or nothing when the document does not write it. */
    referenceTo(part: object): string | undefined;
    /** The same reference as a pointer from the top of the document. */
    pointerTo(part: object): string | undefined;
    /** Every address a part of the document declares. */
    addresses: readonly string[];
};

/** One key as a token of a URI fragment, its pointer escapes already written. */
function inUri(pointer: string): string {
    return pointer.toWellFormed().split('/').map(encodeURIComponent).join('/');
}

function read(root: Schema): Resources {
    const top: Resource = { schema: root, base: '', pointer: '' };
    const reading: Reading = {
        idKey: idKeyOf(draftOf(root)),
        placed: new Map(),
        addresses: new Map(),
    };

    place(root, { resource: top, pointer: '', named: false }, reading);

    return {
        addresses: [...reading.addresses.keys()],
        pointerTo(part) {
            const pointer = reading.placed.get(part)?.pointer;

            // Unencoded: whoever only follows pointers reads each token as a key.
            return pointer === undefined ? undefined : `#${pointer}`;
        },
        referenceTo(part) {
            const found = reading.placed.get(part);

            if (found === undefined) {
                return undefined;
            }

            const { resource, pointer } = found;
            // The top keeps the plain pointer the checker reads it by, whatever address it has.
            const from = resource.schema === root ? '' : resource.base;

            return `${from}#${inUri(pointer.slice(resource.schema === root ? 0 : resource.pointer.length))}`;
        },
        targetsOf(from, reference) {
            if (typeof reference !== 'string') {
                return [];
            }

            return reached(reference, reading.placed.get(from)?.resource ?? top, reading);
        },
    };
}

const READ = new WeakMap<object, Resources>();

/** The resources of a document, read once. */
export function resourcesOf(root: Schema): Resources {
    const known = READ.get(root) ?? read(root);

    READ.set(root, known);

    return known;
}
