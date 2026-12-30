import { addressOf } from '../schema-resources/schema-draft.js';
import { allSpotsOf } from '../schema-strictness/schema-spots.js';
import { isRecord } from '../validate-value/schema-issue.js';

import { modelAddress } from './model-address.js';

type Schema = Record<string, unknown>;

/** How the models of one resolution are written: where an address goes, and those taken. */
export type Addressing = { idKey: '$id' | 'id'; taken: Set<string> };

/** Points what a model cites of itself by an address at the one it goes by instead. */
function recited(model: unknown, { from, to }: { from: string; to: string }): void {
    for (const { schema } of allSpotsOf(model)) {
        const { $ref } = schema;

        if (typeof $ref !== 'string' || $ref.startsWith('#')) {
            continue;
        }

        const [uri = '', fragment] = $ref.split('#');

        if (addressOf(uri, to) === from) {
            schema['$ref'] = fragment === undefined ? to : `${to}#${fragment}`;
        }
    }
}

/**
 * The address a model goes by: the one it declares when no other part took it, or else ours, and
 * what it cites of itself follows.
 */
export function addressModel(model: unknown, name: string, addressing: Addressing): string {
    const ours = modelAddress(name);
    const written = isRecord(model) ? model[addressing.idKey] : undefined;
    const declared = addressOf(written, ours);
    const free = declared !== undefined && !addressing.taken.has(declared);
    const address = free ? declared : ours;

    if (declared !== undefined && !free) {
        recited(model, { from: declared, to: ours });
    }

    addressing.taken.add(address);

    return address;
}

/** Puts a reference where a draft that reads it alone still reads what is written beside it. */
function besideRef(schema: Schema): Schema {
    const { $ref, allOf, ...rest } = schema;

    if ($ref === undefined) {
        return schema;
    }

    return { ...rest, allOf: [...(Array.isArray(allOf) ? (allOf as unknown[]) : []), { $ref }] };
}

/**
 * The same over every schema of a document, in place: for one that declares no draft and is
 * judged by an old one, whose references would hide what it wrote beside them.
 */
export function keepBesideRefs(document: unknown): void {
    for (const { schema } of allSpotsOf(document)) {
        const kept = besideRef(schema);

        if (kept !== schema) {
            delete schema['$ref'];
            schema['allOf'] = kept['allOf'];
        }
    }
}

/**
 * A model as it sits among the definitions: a resource of its own by its address, so its
 * pointers, ids and anchors count from itself as they did.
 */
export function asResource(model: unknown, address: string, { idKey }: Addressing): Schema {
    if (!isRecord(model)) {
        return { [idKey]: address, allOf: [model] };
    }

    // Its draft was read for the whole document, and its address is the one given here.
    const taken = new Set(['$schema', '$id', idKey]);
    const written = Object.entries(model).filter(([key]) => !taken.has(key));

    return besideRef({ [idKey]: address, ...Object.fromEntries(written) });
}
