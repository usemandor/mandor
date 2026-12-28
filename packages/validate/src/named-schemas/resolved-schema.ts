import { idKeyOf, readsRefAlone } from '../schema-resources/schema-draft.js';
import { resourcesOf } from '../schema-resources/schema-resources.js';
import { isRecord } from '../validate-value/schema-issue.js';

import { type Addressing, addressModel, asResource, keepBesideRefs } from './model-resource.js';
import { type NamedRef, namedRefsOf } from './named-refs.js';
import {
    declaredDraft,
    type NamedSchemas,
    type Reached,
    reachedBy,
    schemaValueOf,
} from './reached-models.js';
import type { UncheckedModel } from './unchecked-model.js';

type Schema = Record<string, unknown>;

/** A schema that stands on its own, and the models it calls that it cannot judge by. */
export type ResolvedSchema = { text: string; unchecked: UncheckedModel[] };

/** Points each name at the address of its model; one not judged by asks for nothing. */
function pointAt(refs: NamedRef[], addresses: ReadonlyMap<string, string>): void {
    for (const { name, schema } of refs) {
        const address = addresses.get(name);

        if (address === undefined) {
            delete schema['$ref'];
        } else {
            schema['$ref'] = address;
        }
    }
}

/** A key for the definition of a model: nothing points at it, so any free one does. */
function freeKey(definitions: Map<string, unknown>, name: string): string {
    // The checker cannot walk a key that means the prototype.
    const first = name.replace(/^__proto__$/, 'proto');
    let key = first;

    for (let next = 2; definitions.has(key); next += 1) {
        key = `${first}-${String(next)}`;
    }

    return key;
}

/**
 * A schema that says no draft takes the one its models say, and what says none with it is read as
 * that draft reads: an old one would hide what stands beside a reference.
 */
function takeDraft(root: Schema, { models, draft }: Reached): void {
    if (draft === undefined || declaredDraft(root) !== undefined) {
        return;
    }

    if (readsRefAlone(draft.name)) {
        [root, ...models.values()]
            .filter((document) => declaredDraft(document) === undefined)
            .forEach(keepBesideRefs);
    }

    root['$schema'] = draft.declared;
}

/** The definitions of the result: its own, and each model it reaches as a resource of its own. */
function definitionsOf(root: Schema, reached: Reached): Map<string, unknown> {
    const addressing: Addressing = {
        idKey: idKeyOf(reached.draft?.name),
        taken: new Set(resourcesOf(root).addresses),
    };
    const addresses = new Map(
        [...reached.models].map(([name, model]) => [name, addressModel(model, name, addressing)]),
    );

    pointAt(reached.refs, addresses);
    takeDraft(root, reached);

    const own = isRecord(root['$defs']) ? Object.entries(root['$defs']) : [];
    const definitions = new Map<string, unknown>(own);

    for (const [name, address] of addresses) {
        const resource = asResource(reached.models.get(name), address, addressing);

        definitions.set(freeKey(definitions, name), resource);
    }

    return definitions;
}

function bundled(root: Schema, refs: NamedRef[], named: NamedSchemas): ResolvedSchema {
    const reached = reachedBy(root, refs, named);
    const definitions = definitionsOf(root, reached);
    const held = definitions.size > 0 ? { $defs: Object.fromEntries(definitions) } : {};

    return { text: JSON.stringify({ ...root, ...held }), unchecked: reached.unchecked };
}

/**
 * The one place a `{"$ref": "Name"}` is resolved: the schema with every schema it reaches by name
 * among its own `$defs`, once each and cycles as they are, so whatever reads a JSON Schema reads
 * this one. A schema that calls nothing by name comes back as the very text it was.
 */
export function resolvedSchema(text: string, named: NamedSchemas): ResolvedSchema {
    // Most schemas call nothing: those are not even read.
    const root = text.includes('"$ref"') ? schemaValueOf(text) : undefined;
    const refs = isRecord(root) ? namedRefsOf(root) : [];

    if (!isRecord(root) || refs.length === 0) {
        return { text, unchecked: [] };
    }

    return bundled(root, refs, named);
}
