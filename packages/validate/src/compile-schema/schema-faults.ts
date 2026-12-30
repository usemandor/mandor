import {
    findNodeAtLocation,
    getNodeValue,
    type JSONPath,
    type Node,
    type ParseError,
    parseTree,
} from 'jsonc-parser';

import { referencedBy, type SchemaObject } from '../instance-assist/schema-tree.js';
import { allSpotsOf, type SchemaSpot } from '../schema-strictness/schema-spots.js';
import type { TextRange } from '../text-range/range-of-pointer.js';
import { isRecord } from '../validate-value/schema-issue.js';

import { compileSchema } from './compile-schema.js';
import { NEEDS_UNICODE } from './pattern-risk.js';
import { appliedInPlace } from './self-reference.js';

/**
 * What keeps a schema from being read, where it is written: a reference to a place it does not
 * have, a pattern that is no regular expression, or a reference that never moves into the value.
 */
export type SchemaFault = TextRange & { why: 'endless' | 'pattern' | 'reference'; written: string };

/** One fault by the keys that lead to it; `isName` when what is wrong is the last key itself. */
type FaultAt = { path: JSONPath; why: SchemaFault['why']; written: string; isName?: boolean };

/** Whether the checker can read it, with the flags it reads it with. */
function isPattern(written: string): boolean {
    try {
        return new RegExp(written, NEEDS_UNICODE.test(written) ? 'u' : '').source !== '';
    } catch {
        return false;
    }
}

function patternFaults({ path, schema }: SchemaSpot): FaultAt[] {
    const own = schema['pattern'];
    const named = isRecord(schema['patternProperties']) ? schema['patternProperties'] : {};
    const names = Object.keys(named).filter((name) => !isPattern(name));
    const wrong = typeof own === 'string' && !isPattern(own) ? [own] : [];

    return [
        ...wrong.map((written) => ({
            path: [...path, 'pattern'],
            why: 'pattern' as const,
            written,
        })),
        ...names.map((written) => ({
            path: [...path, 'patternProperties', written],
            why: 'pattern' as const,
            written,
            isName: true,
        })),
    ];
}

/** A reference inside its own document that reaches nothing, or comes back to where it is. */
function referenceFaults(root: SchemaObject, { path, schema }: SchemaSpot): FaultAt[] {
    const written = schema['$ref'];

    if (typeof written !== 'string' || !written.startsWith('#')) {
        return [];
    }

    const at = { path: [...path, '$ref'], written };
    const targets = referencedBy(root, schema);

    if (targets.length === 0) {
        return [{ ...at, why: 'reference' }];
    }

    return targets.some((target) => appliedInPlace(root, target).has(schema))
        ? [{ ...at, why: 'endless' }]
        : [];
}

function nodeOf(root: Node, { isName, path }: FaultAt): Node | undefined {
    const node = findNodeAtLocation(root, path);

    // The node at a key is its value: the name is the first child of the pair that holds it.
    return isName === true ? node?.parent?.children?.[0] : node;
}

/**
 * What an editor marks of a schema that cannot be read, beyond its syntax and what the
 * metaschema refuses, which the editor marks by itself. A schema that reads has none.
 */
export function schemaFaults(text: string): SchemaFault[] {
    if (!('message' in compileSchema(text))) {
        return [];
    }

    const errors: ParseError[] = [];
    const root = parseTree(text, errors, { allowTrailingComma: true });
    const schema: unknown = root === undefined ? undefined : getNodeValue(root);

    // A text half written says nothing yet of what its references reach.
    if (root === undefined || errors.length > 0 || !isRecord(schema)) {
        return [];
    }

    return allSpotsOf(schema)
        .flatMap((spot) => [...patternFaults(spot), ...referenceFaults(schema, spot)])
        .flatMap((fault) => {
            const node = nodeOf(root, fault);

            return node === undefined
                ? []
                : [
                      {
                          from: node.offset,
                          to: node.offset + node.length,
                          why: fault.why,
                          written: fault.written,
                      },
                  ];
        });
}
