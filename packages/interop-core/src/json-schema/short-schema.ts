import { type Described, painted } from './painted-schema.js';
import { referenceLoops } from './reference-loops.js';
import { sampledShape } from './sampled-schema.js';
import type { Schema } from './schema-walk.js';
import { unrolledSizes } from './unrolled.js';

/** A sample of more schemas than this is no example anyone reads. */
const MOST_SAMPLED = 5000;

type Sizes = (schema: unknown) => number;

/** Read once per document: its every operation asks for the sizes of the same models. */
const SIZES = new WeakMap<Record<string, unknown>, Sizes>();

function isShort({ schema, root }: Described): boolean {
    const sizes = SIZES.get(root) ?? unrolledSizes(root, sampledShape);

    SIZES.set(root, sizes);

    return sizes(schema) <= MOST_SAMPLED;
}

/**
 * The schema to sample where the document's own would give an endless or a long example. A sample
 * takes every way down to a model, so it grows with the number of ways and not of models: where
 * models cite one another, and where they share others layer upon layer. None where the schema is
 * sampled as it is.
 */
export function shortSchema(schema: Schema, root: Record<string, unknown>): Described | undefined {
    const cut = referenceLoops(root).reachedBy(schema) ? painted(schema, root, false) : undefined;

    return isShort(cut ?? { schema, root }) ? cut : painted(schema, root, true);
}
