import { isRecord } from '../ir/is-record.js';

import { asRecord, listAt } from './node-access.js';
import type { Schema } from './schema-walk.js';

/** Whether a schema says its own value: a sample takes it and reads nothing under it. */
export function givesValue(node: Schema): boolean {
    const said = [node['example'], node['const'], node['default']];

    return (
        said.some((value) => value !== undefined) ||
        listAt(node, 'examples').length > 0 ||
        listAt(node, 'enum').length > 0
    );
}

/** The alternative a sample takes: the first of `oneOf`, else the first of `anyOf`. */
export function sampledUnion(node: Schema): 'oneOf' | 'anyOf' | undefined {
    return (['oneOf', 'anyOf'] as const).find((key) => listAt(node, key).length > 0);
}

/** The schemas right under one that a sample reads. */
function sampledChildren(node: Schema): unknown[] {
    const union = sampledUnion(node);
    const single = ['additionalProperties', 'items', 'contains', 'if', 'then'];

    return [
        ...Object.values(asRecord(node['properties'])),
        ...single.flatMap((key) => [node[key]].flat()),
        ...listAt(node, 'prefixItems'),
        ...listAt(node, 'allOf'),
        ...(union === undefined ? [] : [listAt(node, union)[0]]),
    ];
}

/** Those of them a value cannot do without: what is required, and what a minimum asks for. */
function demandedChildren(node: Schema): unknown[] {
    const union = sampledUnion(node);
    const required = listAt(node, 'required');

    return [
        ...Object.entries(asRecord(node['properties'])).flatMap(([name, child]) =>
            required.includes(name) ? [child] : [],
        ),
        ...(node['minItems'] === undefined ? [] : [node['items']].flat()),
        ...(node['minProperties'] === undefined ? [] : [node['additionalProperties']]),
        ...listAt(node, 'prefixItems'),
        ...listAt(node, 'allOf'),
        ...(union === undefined ? [] : [listAt(node, union)[0]]),
    ];
}

/** What of a schema is written: how many schemas of its own, and the models it names. */
type Shape = { own: number; references: string[] };

function shapeOf(node: unknown, childrenOf: (node: Schema) => unknown[]): Shape {
    if (!isRecord(node)) {
        return { own: 0, references: [] };
    }

    if (typeof node['$ref'] === 'string') {
        return { own: 0, references: [node['$ref']] };
    }

    const under = givesValue(node) ? [] : childrenOf(node).map((each) => shapeOf(each, childrenOf));

    return {
        own: under.reduce((size, each) => size + each.own, 1),
        references: under.flatMap((each) => each.references),
    };
}

/** A schema as a sample of it reads it. */
export function sampledShape(node: unknown): Shape {
    return shapeOf(node, sampledChildren);
}

/** A schema as the least value of it has to be written. */
export function demandedShape(node: unknown): Shape {
    return shapeOf(node, demandedChildren);
}

/** The references a sample of this schema follows, without following them. */
export function sampledReferences(node: unknown): string[] {
    return sampledShape(node).references;
}
