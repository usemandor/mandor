import {
    isRecord,
    loopsIn,
    pointerOf,
    recordAt,
    type Schema,
    unrolledSizes,
} from '@mandor/interop-core';
import { parse } from 'yaml';

import { isModelSchema } from './model-schemas.js';
import { plainSchema, writesJsonSchema } from './schema-format.js';

/** What a reference set aside is written under: to the parser it is one more word of a schema. */
const SET_ASIDE = 'x-mandor-ref';

/** The parser follows every way to a model: past this many schemas in all, large ones stay. */
const MOST_FOLLOWED = 20_000;
const MOST_IN_ONE = 500;

/** A reference that names a part of the contract, which the parser has to follow to read it. */
const PARTS = [
    /^#\/(channels|servers|operations)\/[^/]+$/,
    /^#\/channels\/[^/]+\/messages\/[^/]+$/,
    /^#\/components\/(servers|serverVariables|channels|operations|messages|securitySchemes)\/[^/]+$/,
    /^#\/components\/(parameters|correlationIds|replies|replyAddresses|externalDocs|tags)\/[^/]+$/,
    /^#\/components\/(operation|message)Traits\/[^/]+$/,
    /^#\/components\/(server|channel|operation|message)Bindings\/[^/]+$/,
];

/** Whether what a reference names is kept by its name there, or read for what it says. */
type Place = 'outside' | 'kept' | 'read';

/** The keys that open a place; a `ws` binding and a parameter are read to fill rows. */
const PLACE_UNDER: ReadonlyMap<string, Place> = new Map([
    ['payload', 'kept'],
    ['headers', 'kept'],
    ['key', 'kept'],
    ['schemas', 'kept'],
    ['ws', 'read'],
    ['parameters', 'read'],
]);

export type SetAside = {
    /** The document as the parser reads it. */
    text: string;
    /** The document as it was written: where the references set aside lead. */
    declared: Record<string, unknown>;
    /** Puts every reference back in what the parser made of the document. */
    restore: (read: unknown) => void;
};

/**
 * The parser writes a model out wherever it is named, so models that hold one another never end
 * and models shared layer upon layer double with each layer. The references to those are set
 * aside before it reads, and put back after, as are those by which a schema calls a model of
 * `components`, which keeps its name. None where the document has no such reference: it reaches
 * the parser as it was written.
 */
export function referencesSetAside(text: string): SetAside | undefined {
    const declared = documentAsWritten(text);

    if (declared === undefined) {
        return undefined;
    }

    const aside = tooLongToFollow(declared);
    const namesModel = modelReferences(declared);
    const found = new Set<string>();

    function isAside(reference: string, place: Place): boolean {
        return aside(reference) || (place === 'kept' && namesModel(reference));
    }

    function renamed(node: unknown, place: Place): unknown {
        if (Array.isArray(node)) {
            return node.map((each) => renamed(each, place));
        }

        if (!isRecord(node)) {
            return node;
        }

        const here = writesAnotherLanguage(node) ? 'read' : place;

        return Object.fromEntries(
            Object.entries(node).map(([key, value]) => {
                if (key !== '$ref' || typeof value !== 'string' || !isAside(value, here)) {
                    return [key, renamed(value, placeUnder(key, here))];
                }

                found.add(value);

                return [SET_ASIDE, value];
            }),
        );
    }

    const cut = JSON.stringify(renamed(declared, 'outside'));

    return found.size > 0 ? { text: cut, declared, restore } : undefined;
}

function placeUnder(key: string, place: Place): Place {
    // One that is open stays open, whatever the keys under it are called.
    if (place !== 'outside') {
        return place;
    }

    return PLACE_UNDER.get(key) ?? place;
}

/** A node that says its schema in a language of its own, where no model is named. */
function writesAnotherLanguage({ schemaFormat }: Schema): boolean {
    return schemaFormat !== undefined && !writesJsonSchema(schemaFormat);
}

/** Which references name, whole, a model of `components`. */
function modelReferences(declared: Schema): (reference: string) => boolean {
    const schemas = recordAt(recordAt(declared, 'components'), 'schemas');

    return (reference) => {
        const [components, section, name = '', ...inside] = pointerOf(reference) ?? [];
        const whole = components === 'components' && section === 'schemas' && inside.length === 0;

        return whole && Object.hasOwn(schemas, name) && isModelSchema(plainSchema(schemas[name]));
    };
}

/**
 * The document as an object; none when it cannot be read, or when an anchor holds itself, and
 * then the parser says what is wrong with it.
 */
export function documentAsWritten(text: string): Record<string, unknown> | undefined {
    try {
        const read: unknown = parse(text, { merge: true });

        JSON.stringify(read);

        return isRecord(read) ? read : undefined;
    } catch {
        return undefined;
    }
}

/** Which references lead somewhere the parser would not come back from, or not soon. */
function tooLongToFollow(root: Record<string, unknown>): (reference: string) => boolean {
    const loops = loopsIn(root, referencesWithin);
    const sizeOf = unrolledSizes(root, (node) => ({
        own: nodesIn(node),
        references: referencesWithin(node).filter((each) => !loops.recursive(each)),
    }));

    function size(reference: string): number {
        return loops.recursive(reference) ? 0 : sizeOf({ $ref: reference });
    }

    const inAll = referencesWithin(root).reduce((sum, each) => sum + size(each), 0);

    return (reference) =>
        pointerOf(reference) !== undefined &&
        !PARTS.some((part) => part.test(reference)) &&
        (loops.recursive(reference) || (inAll > MOST_FOLLOWED && size(reference) > MOST_IN_ONE));
}

/** Every reference written anywhere under a node, without following any. */
function referencesWithin(node: unknown, into: string[] = []): string[] {
    if (typeof node !== 'object' || node === null) {
        return into;
    }

    for (const [key, value] of Object.entries(node)) {
        if (key === '$ref' && typeof value === 'string') {
            into.push(value);
        }

        referencesWithin(value, into);
    }

    return into;
}

/** How many objects and lists a node is written with. */
function nodesIn(node: unknown): number {
    return typeof node === 'object' && node !== null
        ? Object.values(node).reduce<number>((sum, each) => sum + nodesIn(each), 1)
        : 0;
}

/** Each reference under its own key again, in the place it had among its neighbours. */
function restore(read: unknown, seen = new Set<unknown>()): void {
    if (typeof read !== 'object' || read === null || seen.has(read)) {
        return;
    }

    seen.add(read);

    if (isRecord(read) && SET_ASIDE in read) {
        for (const [key, value] of Object.entries(read)) {
            Reflect.deleteProperty(read, key);
            read[key === SET_ASIDE ? '$ref' : key] = value;
        }
    }

    for (const each of Object.values(read)) {
        restore(each, seen);
    }
}
