import { parse, type ParseError } from 'jsonc-parser';

import { draftOf, idKeyOf } from '../schema-resources/schema-draft.js';
import { resourcesOf } from '../schema-resources/schema-resources.js';
import { isRecord } from '../validate-value/schema-issue.js';

import { type Addressing, addressModel, asResource } from './model-resource.js';
import { type NamedRef, namedRefsOf } from './named-refs.js';

/** JSON Schema texts by the name a `$ref` calls them. */
export type NamedSchemas = ReadonlyMap<string, string>;

/** A schema that stands on its own, and the names it uses that could not be read. */
export type ResolvedSchema = { text: string; unresolved: string[] };

/** The models a schema reaches, the references that call one, and the names that could not. */
type Reached = {
    models: Map<string, unknown>;
    refs: NamedRef[];
    unresolved: Set<string>;
};

/** The value a schema text says, or nothing when it is not JSON: whoever compiles it says so. */
function schemaValueOf(text: string): unknown {
    const errors: ParseError[] = [];
    const value: unknown = parse(text, errors, { allowTrailingComma: true });

    return errors.length === 0 ? value : undefined;
}

/** Every model the refs reach, straight or through others, read once each so a cycle ends. */
function reachedBy(refs: NamedRef[], named: NamedSchemas): Reached {
    const reached: Reached = { models: new Map(), refs: [...refs], unresolved: new Set() };

    // A list walked while it grows: what a model calls is followed after it.
    for (const { name } of reached.refs) {
        if (reached.models.has(name) || reached.unresolved.has(name)) {
            continue;
        }

        const model = schemaValueOf(named.get(name) ?? '');

        if (model === undefined) {
            reached.unresolved.add(name);
        } else {
            reached.models.set(name, model);
            reached.refs.push(...namedRefsOf(model));
        }
    }

    return reached;
}

function freeKey(definitions: Map<string, unknown>, name: string): string {
    let key = name;

    for (let next = 2; definitions.has(key); next += 1) {
        key = `${name}-${String(next)}`;
    }

    return key;
}

/** The definitions of the result: its own, and each model it reaches as a resource of its own. */
function definitionsOf(root: Record<string, unknown>, { models, refs }: Reached) {
    const addressing: Addressing = {
        idKey: idKeyOf(draftOf(root)),
        taken: new Set(resourcesOf(root).addresses),
    };
    const addresses = new Map(
        [...models].map(([name, model]) => [name, addressModel(model, name, addressing)]),
    );

    // Each name is pointed at its model; one that cannot be read asks for nothing.
    for (const { name, schema } of refs) {
        const address = addresses.get(name);

        if (address === undefined) {
            delete schema['$ref'];
        } else {
            schema['$ref'] = address;
        }
    }

    const own = isRecord(root['$defs']) ? Object.entries(root['$defs']) : [];
    const definitions = new Map<string, unknown>(own);

    for (const [name, address] of addresses) {
        const resource = asResource(models.get(name), address, addressing);

        definitions.set(freeKey(definitions, name), resource);
    }

    return definitions;
}

function bundled(
    root: Record<string, unknown>,
    refs: NamedRef[],
    named: NamedSchemas,
): ResolvedSchema {
    const reached = reachedBy(refs, named);
    const definitions = definitionsOf(root, reached);
    const held = definitions.size > 0 ? { $defs: Object.fromEntries(definitions) } : {};

    return {
        text: JSON.stringify({ ...root, ...held }),
        unresolved: [...reached.unresolved],
    };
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
        return { text, unresolved: [] };
    }

    return bundled(root, refs, named);
}
