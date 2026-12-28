import {
    findNodeAtLocation,
    getNodeValue,
    type JSONPath,
    parseTree,
    type Node,
} from 'jsonc-parser';

import { allSpotsOf } from '../schema-strictness/schema-spots.js';
import type { TextRange } from '../text-range/range-of-pointer.js';
import { isRecord } from '../validate-value/schema-issue.js';

import { judgedField } from './judged-field.js';
import { uncheckedName, uncheckedPattern } from './pattern-risk.js';

/** A pattern the checker leaves out, and the field of a value it would have judged. */
export type UncheckedPattern = { field: string; pattern: string };

/** One pattern of a schema left out, the keys of that schema that write it, and how. */
type LeftOut = { keys: string[]; pattern: string; isName: boolean };

/**
 * The patterns of a schema text no value is checked against. Whoever tells a verdict says them
 * too: a value that was not looked at is not one that meets the schema.
 */
export function uncheckedPatterns(source: string): UncheckedPattern[] {
    const root = parseTree(source, [], { allowTrailingComma: true });

    if (root === undefined) {
        return [];
    }

    return allSpotsOf(getNodeValue(root)).flatMap(({ schema, path }) =>
        leftOutOf(schema).map(({ keys, pattern }) => ({
            field: judgedField([...path, ...keys]),
            pattern,
        })),
    );
}

/** The pattern of one schema and the names of its `patternProperties` that the checker leaves out. */
function leftOutOf(schema: Record<string, unknown>): LeftOut[] {
    const pattern = schema['pattern'];
    const named = isRecord(schema['patternProperties']) ? schema['patternProperties'] : {};
    const own =
        typeof pattern === 'string' && uncheckedPattern(pattern)
            ? [{ keys: ['pattern'], pattern, isName: false }]
            : [];
    const names = Object.keys(named)
        .filter(uncheckedName)
        .map((name) => ({ keys: ['patternProperties', name], pattern: name, isName: true }));

    return [...own, ...names];
}

/**
 * Where a schema text writes each pattern the checker leaves out, so the editor of the schema
 * can say so over it: a value it judges is let through that pattern, and whoever wrote it sees
 * why. Read as the checker reads the text, comments and a trailing comma included.
 */
export function uncheckedPatternRanges(source: string): TextRange[] {
    const root = parseTree(source, [], { allowTrailingComma: true });

    if (root === undefined) {
        return [];
    }

    return allSpotsOf(getNodeValue(root))
        .flatMap(({ schema, path }) => uncheckedNodesOf(root, schema, path))
        .map((node) => ({ from: node.offset, to: node.offset + node.length }));
}

/** Where the text writes each of them: the value of `pattern`, or the name that is the pattern. */
function uncheckedNodesOf(root: Node, schema: Record<string, unknown>, path: JSONPath): Node[] {
    const written = leftOutOf(schema).map(({ keys, isName }) => {
        const node = findNodeAtLocation(root, [...path, ...keys]);

        // The node at a key is its value: the name is the first child of the pair that holds it.
        return isName ? node?.parent?.children?.[0] : node;
    });

    return written.filter((node): node is Node => node !== undefined);
}
