import { childSpotsOf } from '../schema-strictness/schema-spots.js';
import { isRecord } from '../validate-value/schema-issue.js';

import { valueAt } from './prune-cuts.js';

/** The keywords whose schemas are reached only where a `$ref` points at them. */
export const SHELVED: ReadonlySet<unknown> = new Set(['$defs', 'definitions']);

/** The references being followed, and those already followed to their end. */
type Trail = { open: Set<string>; closed: Set<string> };

/** Whether a schema reaches itself again through its references, however deep inside. */
export function refersToItself(schema: unknown): boolean {
    return reaches(schema, schema, { open: new Set(), closed: new Set() });
}

function reaches(node: unknown, root: unknown, trail: Trail): boolean {
    if (!isRecord(node)) {
        return false;
    }

    const inside = childSpotsOf({ path: [], schema: node, inPlace: false }).some(
        ({ path, schema }) => !SHELVED.has(path[0]) && reaches(schema, root, trail),
    );

    return inside || follows(node['$ref'], root, trail);
}

function follows(ref: unknown, root: unknown, trail: Trail): boolean {
    if (typeof ref !== 'string' || !ref.startsWith('#') || trail.closed.has(ref)) {
        return false;
    }

    if (trail.open.has(ref)) {
        return true;
    }

    trail.open.add(ref);

    const found = reaches(valueAt(root, ref.slice(1)), root, trail);

    trail.open.delete(ref);
    trail.closed.add(ref);

    return found;
}
