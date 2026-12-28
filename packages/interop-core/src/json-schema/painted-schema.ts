import { isRecord } from '../ir/is-record.js';

import { asRecord, listAt, recordAt } from './node-access.js';
import { type ReferenceLoops, referenceLoops, targetOf } from './reference-loops.js';
import { demandedShape, givesValue, sampledUnion } from './sampled-schema.js';
import { pointerOf, type Schema, stepText } from './schema-walk.js';
import { unrolledSizes } from './unrolled.js';

/**
 * The definition the models as a sample reads them are written under, apart from what the
 * document wrote. Under `$defs` no generator takes them for a value of the sample.
 */
const PAINTED = 'x-mandor-painted';

/** A model written again is left empty where even its least is more schemas than this. */
const MOST_AGAIN = 50;

/** A model that has a place and waits to be written there. */
type Queued = { target: string; brief: boolean; at: string; name: string };

/** The models a sample reads, each written once: in full, or cut to fewer of them. */
type Painting = {
    root: Record<string, unknown>;
    loops: ReferenceLoops;
    /** Every model written again is cut, not only those of a loop: the sample was still long. */
    short: boolean;
    /** How much the least value of a schema comes to. */
    least: (schema: unknown) => number;
    full: Map<string, string>;
    brief: Map<string, string>;
    queue: Queued[];
    models: Record<string, unknown>;
};

/** The model being written. */
type At = { painting: Painting; from: string | undefined; brief: boolean };

export type Described = { schema: Schema; root: Record<string, unknown> };

/**
 * The schema with its models painted apart. Each is written in full once, the nearest first.
 * Anywhere else one that cites itself is written with its own fields and none of the models of
 * its loop, and where the model that holds it is of that loop and does not require it, not at
 * all. With `short`, every model written again is written with none of the models it may leave
 * out.
 */
export function painted(schema: Schema, root: Record<string, unknown>, short: boolean): Described {
    const painting: Painting = {
        root,
        loops: referenceLoops(root),
        short,
        least: unrolledSizes(root, demandedShape),
        full: new Map(),
        brief: new Map(),
        queue: [],
        models: {},
    };
    const written = paintedSchema(schema, { painting, from: undefined, brief: false });

    paintQueue(painting);

    const definitions = { ...recordAt(root, '$defs'), [PAINTED]: painting.models };

    return { schema: asRecord(written), root: { ...root, $defs: definitions } };
}

/** Writes what is queued, and what that queues in turn: the list grows while it is walked. */
function paintQueue(painting: Painting): void {
    for (const { target, brief, at, name } of painting.queue) {
        const model = targetOf(target, painting.root);

        painting.models[at] = { [name]: paintedSchema(model, { painting, from: target, brief }) };
    }
}

/** The place of a model among the painted ones, taken the first time; its name ends it, as XML reads. */
function placeOf(target: string, brief: boolean, painting: Painting): string {
    const places = brief ? painting.brief : painting.full;
    const known = places.get(target);

    if (known !== undefined) {
        return known;
    }

    const at = String(painting.queue.length);
    const name = String(pointerOf(target)?.at(-1));
    const place = `#/$defs/${PAINTED}/${at}/${stepText(name)}`;

    places.set(target, place);
    painting.queue.push({ target, brief, at, name });

    return place;
}

function paintedSchema(node: unknown, at: At): unknown {
    if (!isRecord(node)) {
        return node;
    }

    if (typeof node['$ref'] === 'string') {
        return paintedReference(node, node['$ref'], at);
    }

    if (givesValue(node)) {
        return node;
    }

    return {
        ...node,
        ...paintedProperties(node, at),
        ...paintedItems(node, at),
        ...paintedExtra(node, at),
        ...paintedLists(node, at),
        ...paintedUnion(node, at),
    };
}

function paintedReference(node: Schema, target: string, at: At): Schema {
    const { painting } = at;
    const again = painting.short || painting.loops.recursive(target);
    const brief = again && (at.brief || painting.full.has(target));

    if (isLeftEmpty(target, brief, at)) {
        return { type: typeOf(targetOf(target, painting.root)) };
    }

    return { ...node, $ref: placeOf(target, brief, painting) };
}

/**
 * A required model that nothing short fills: one of the loop that is being cut, or, in a short
 * sample, one whose least value is long itself.
 */
function isLeftEmpty(target: string, brief: boolean, { painting, from, brief: within }: At) {
    if (within && from !== undefined && painting.loops.together(from, target)) {
        return true;
    }

    return brief && painting.short && painting.least({ $ref: target }) > MOST_AGAIN;
}

function typeOf(model: Schema): unknown {
    return [model['type']].flat()[0] ?? (model['items'] === undefined ? 'object' : 'array');
}

/** The model a schema stands for: a reference, alone or wrapped to say something beside it. */
function modelOf(node: unknown): string | undefined {
    if (!isRecord(node)) {
        return undefined;
    }

    if (typeof node['$ref'] === 'string') {
        return node['$ref'];
    }

    const union = sampledUnion(node);
    const wrapped = union === undefined ? listAt(node, 'allOf') : listAt(node, union).slice(0, 1);

    return wrapped.length === 1 ? modelOf(wrapped[0]) : undefined;
}

/**
 * Whether what may be left out is: it stands for a model already painted in this same loop, or,
 * in a short sample, it is a model inside one that is written again.
 */
function isCut(node: unknown, { painting, from, brief }: At): boolean {
    const target = modelOf(node);

    if (target === undefined) {
        return false;
    }

    if (painting.short && brief) {
        return true;
    }

    return (
        from !== undefined &&
        painting.loops.together(from, target) &&
        (brief || painting.full.has(target))
    );
}

function paintedProperties(node: Schema, at: At): Schema {
    if (!isRecord(node['properties'])) {
        return {};
    }

    const required = listAt(node, 'required');
    const properties = Object.entries(node['properties']).flatMap(([name, child]) =>
        !required.includes(name) && isCut(child, at) ? [] : [[name, paintedSchema(child, at)]],
    );

    return { properties: Object.fromEntries(properties) };
}

/** A list of a model already painted goes empty, unless it asks for some. */
function paintedItems(node: Schema, at: At): Schema {
    const items = node['items'];

    if (items === undefined || Array.isArray(items)) {
        return Array.isArray(items) ? { items: paintedEach(items, at) } : {};
    }

    return node['minItems'] === undefined && isCut(items, at)
        ? { type: node['type'] ?? 'array', items: undefined }
        : { items: paintedSchema(items, at) };
}

function paintedExtra(node: Schema, at: At): Schema {
    const extra = node['additionalProperties'];

    if (!isRecord(extra)) {
        return {};
    }

    return node['minProperties'] === undefined && isCut(extra, at)
        ? { type: node['type'] ?? 'object', additionalProperties: undefined }
        : { additionalProperties: paintedSchema(extra, at) };
}

function paintedEach(list: readonly unknown[], at: At): unknown[] {
    return list.map((each) => paintedSchema(each, at));
}

function paintedLists(node: Schema, at: At): Schema {
    const lists = ['allOf', 'prefixItems'].flatMap((key): [string, unknown][] => {
        const list = node[key];

        return Array.isArray(list) ? [[key, paintedEach(list, at)]] : [];
    });
    const single = ['contains', 'if', 'then'].flatMap((key): [string, unknown][] =>
        node[key] === undefined ? [] : [[key, paintedSchema(node[key], at)]],
    );

    return Object.fromEntries([...lists, ...single]);
}

/** Only the alternative the sample takes, and the discriminator naming it where it now is. */
function paintedUnion(node: Schema, at: At): Schema {
    const union = sampledUnion(node);

    if (union === undefined) {
        return {};
    }

    const [first] = listAt(node, union);
    const written = paintedSchema(first, at);

    return { [union]: [written], ...renamedMapping(node, first, written) };
}

function renamedMapping(node: Schema, before: unknown, after: unknown): Schema {
    const discriminator = asRecord(node['discriminator']);
    const from = asRecord(before)['$ref'];
    const to = asRecord(after)['$ref'];

    if (!isRecord(discriminator['mapping']) || typeof from !== 'string') {
        return {};
    }

    const mapping = Object.entries(discriminator['mapping']).map(
        ([value, target]): [string, unknown] => [
            value,
            from === target || from === `#/components/schemas/${String(target)}` ? to : target,
        ],
    );

    return { discriminator: { ...discriminator, mapping: Object.fromEntries(mapping) } };
}
