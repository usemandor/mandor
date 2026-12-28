import {
    asRecord,
    recordAt,
    pointerOf,
    referencesOf,
    stepText,
    targetOf,
    unrolledSizes,
    isRecord,
} from '@mandor/interop-core';

/** A model that comes to more schemas than this is not written out where it is named. */
const MOST_FOLLOWED = 50_000;

function everyReference(schema: unknown): { own: number; references: string[] } {
    return { own: 1, references: referencesOf(schema) };
}

/** Whether what a reference names comes to more than can be followed in place. */
function tooMuch(document: Record<string, unknown>): (reference: string) => boolean {
    const sizeOf = unrolledSizes(document, everyReference);

    return (reference) => sizeOf({ $ref: reference }) > MOST_FOLLOWED;
}

/**
 * Whether the models of a document share one another so much that following every reference
 * would not end: the ways down to a model multiply layer upon layer.
 */
export function unrollsTooFar(raw: Record<string, unknown>): boolean {
    const isTooMuch = tooMuch(raw);
    const places = [
        ['#/definitions/', recordAt(raw, 'definitions')],
        ['#/components/schemas/', recordAt(recordAt(raw, 'components'), 'schemas')],
    ] as const;

    return places.some(([place, models]) =>
        Object.keys(models).some((name) => isTooMuch(`${place}${stepText(name)}`)),
    );
}

/**
 * A document whose models chain deeper than the parser follows. It is checked with what its
 * models cite of one another left out, so each is read alone, and followed by hand.
 */
export function withModelsApart(raw: Record<string, unknown>): Record<string, unknown> {
    const components = recordAt(raw, 'components');

    return {
        ...raw,
        ...(isRecord(raw['definitions']) && { definitions: apart(raw['definitions']) }),
        ...(isRecord(components['schemas']) && {
            components: { ...components, schemas: apart(components['schemas']) },
        }),
    };
}

function apart(node: unknown): unknown {
    if (Array.isArray(node)) {
        return node.map(apart);
    }

    if (!isRecord(node)) {
        return node;
    }

    return typeof node['$ref'] === 'string'
        ? {}
        : Object.fromEntries(Object.entries(node).map(([key, value]) => [key, apart(value)]));
}

/**
 * Every local reference of a document followed, but the one that leads back to itself and the one
 * that names a model too large to write out: both stay as written.
 */
export function followedAll(document: Record<string, unknown>): Record<string, unknown> {
    const read = new Map<string, unknown>();
    const reading = new Set<string>();
    const isTooMuch = tooMuch(document);

    function walk(node: unknown): unknown {
        if (Array.isArray(node)) {
            return node.map(walk);
        }

        if (!isRecord(node)) {
            return node;
        }

        const reference = node['$ref'];

        return typeof reference === 'string' && pointerOf(reference) !== undefined
            ? follow(node, reference)
            : walkKeys(node);
    }

    function walkKeys(node: Record<string, unknown>): Record<string, unknown> {
        return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, walk(value)]));
    }

    /** What stands beside a reference says it over what the reference names. */
    function follow(node: Record<string, unknown>, reference: string): unknown {
        if (reading.has(reference) || isTooMuch(reference)) {
            return node;
        }

        if (!read.has(reference)) {
            reading.add(reference);
            read.set(reference, walk(targetOf(reference, document)));
            reading.delete(reference);
        }

        const beside = Object.fromEntries(Object.entries(node).filter(([key]) => key !== '$ref'));
        const found = read.get(reference);

        return Object.keys(beside).length === 0 ? found : { ...asRecord(found), ...beside };
    }

    return walkKeys(document);
}
