import type { JsonError, SchemaNode } from 'json-schema-library';

import type { SchemaObject } from '../instance-assist/schema-tree.js';
import { isRecord } from '../validate-value/schema-issue.js';

/** Whether a value meets one of the schemas written inside the document. */
export type Meets = (schema: SchemaObject, value: unknown) => boolean;

/** One key as a token of a reference: the pointer escaped, then the fragment of a URI. */
function tokenOf(key: string): string {
    return encodeURIComponent(key.toWellFormed().replaceAll('~', '~0').replaceAll('/', '~1'));
}

/** The reference to every object of the document. */
function referencesOf(
    value: unknown,
    reference: string,
    into: Map<unknown, string>,
): Map<unknown, string> {
    if (!isRecord(value) && !Array.isArray(value)) {
        return into;
    }

    into.set(value, reference);
    Object.entries(value).forEach(([key, each]) => {
        referencesOf(each, `${reference}/${tokenOf(key)}`, into);
    });

    return into;
}

/** The checker answers a reference with a node, or with why there is none. */
function isNode(found: SchemaNode | JsonError): found is SchemaNode {
    return 'context' in found;
}

/** Judges a value against one part of the schema, with the checker that read the whole. */
export function variantCheck(root: SchemaObject, node: SchemaNode): Meets {
    const references = referencesOf(root, '#', new Map());
    const nodes = new Map<SchemaObject, SchemaNode | JsonError>();

    return (schema, value) => {
        const reference = references.get(schema);

        // A part the document does not write cannot be judged, so it is not ruled out.
        if (reference === undefined) {
            return true;
        }

        const variant = nodes.get(schema) ?? node.getNodeRef(reference);

        nodes.set(schema, variant);

        // A part the checker cannot reach, under a pattern left out of it, is not ruled out.
        return !isNode(variant) || variant.validate(value).valid;
    };
}
