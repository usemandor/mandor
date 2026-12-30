import { referencedBy, type SchemaObject } from '../instance-assist/schema-tree.js';
import { childSpotsOf, type SchemaSpot } from '../schema-strictness/schema-spots.js';

/** The keywords whose schemas apply to nothing until a reference reaches them. */
const DEFINITIONS = new Set<unknown>(['$defs', 'definitions']);

/** The schemas a schema holds, whether each describes the same value or one inside it. */
function heldBy(schema: SchemaObject): SchemaSpot[] {
    return childSpotsOf({ path: [], schema, inPlace: false });
}

/** The schemas applied to the value `schema` is applied to: beside it, and by its references. */
function sameValueAs(root: SchemaObject, schema: SchemaObject): SchemaObject[] {
    const beside = heldBy(schema).filter((spot) => spot.inPlace);

    return [...beside.map((spot) => spot.schema), ...referencedBy(root, schema)];
}

/** A schema, the root by default, and every one it applies to its own value, without moving into it. */
export function appliedInPlace(root: SchemaObject, from = root): Set<SchemaObject> {
    const found = new Set([from]);

    // A set walked while it grows is walked whole, what was just added included.
    for (const schema of found) {
        for (const next of sameValueAs(root, schema)) {
            found.add(next);
        }
    }

    return found;
}

/** Every schema the root ever applies, to whatever value. */
function appliedBy(root: SchemaObject): SchemaObject[] {
    const found = new Set([root]);

    // A set walked while it grows is walked whole, what was just added included.
    for (const schema of found) {
        const held = heldBy(schema).filter((spot) => !DEFINITIONS.has(spot.path[0]));

        for (const next of [...held.map((spot) => spot.schema), ...referencedBy(root, schema)]) {
            found.add(next);
        }
    }

    return [...found];
}

/**
 * Whether checking a value against the schema would never end: a schema that applies itself to
 * the same value, straight or through others, which the checker follows until its stack runs out.
 * The same reference one property down ends with the value, and is how a tree is written.
 */
export function loopsInPlace(root: SchemaObject): boolean {
    const all = appliedBy(root);
    /** How many schemas still apply each one to their own value. */
    const waiting = new Map<SchemaObject, number>();

    function count(schema: SchemaObject, by: number): void {
        waiting.set(schema, (waiting.get(schema) ?? 0) + by);
    }

    function released(schema: SchemaObject): boolean {
        count(schema, -1);

        return waiting.get(schema) === 0;
    }

    for (const next of all.flatMap((schema) => sameValueAs(root, schema))) {
        count(next, 1);
    }

    // Kahn's order: what a loop holds never stops being waited for.
    const free = all.filter((schema) => !waiting.has(schema));

    for (const schema of free) {
        free.push(...sameValueAs(root, schema).filter(released));
    }

    return free.length < all.length;
}
