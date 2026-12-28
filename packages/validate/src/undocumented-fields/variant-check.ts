import type { JsonError, SchemaNode } from 'json-schema-library';

import type { SchemaObject } from '../instance-assist/schema-tree.js';
import { resourcesOf } from '../schema-resources/schema-resources.js';

/** Whether a value meets one of the schemas written inside the document. */
export type Meets = (schema: SchemaObject, value: unknown) => boolean;

/** The checker answers a reference with a node, or with why there is none. */
function isNode(found: SchemaNode | JsonError): found is SchemaNode {
    return 'context' in found;
}

/** Judges a value against one part of the schema, with the checker that read the whole. */
export function variantCheck(root: SchemaObject, node: SchemaNode): Meets {
    const resources = resourcesOf(root);
    const nodes = new Map<SchemaObject, SchemaNode | JsonError>();

    return (schema, value) => {
        const reference = resources.referenceTo(schema);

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
