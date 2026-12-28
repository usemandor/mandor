import { parse, type ParseError } from 'jsonc-parser';

import { childSpotsOf, type SchemaSpot } from '../schema-strictness/schema-spots.js';
import { isRecord } from '../validate-value/schema-issue.js';

import { namedRefsOf } from './named-refs.js';

/** JSON Schema texts by the name a `$ref` calls them. */
export type NamedSchemas = ReadonlyMap<string, string>;

/** A schema that stands on its own, and the names it uses that could not be read. */
export type ResolvedSchema = { text: string; unresolved: string[] };

/** What one resolution gathers: the definitions of the result, and the schemas still to read. */
type Bundle = {
    named: NamedSchemas;
    definitions: Map<string, unknown>;
    keys: Map<string, string>;
    pending: unknown[];
    unresolved: Set<string>;
};

/** The value a schema text says, or nothing when it is not JSON: whoever compiles it says so. */
function schemaValueOf(text: string): unknown {
    const errors: ParseError[] = [];
    const value: unknown = parse(text, errors, { allowTrailingComma: true });

    return errors.length === 0 ? value : undefined;
}

/** A pointer into the document that writes it. */
const OWN_POINTER = /^#(?=$|\/)/;

/**
 * Writes the own pointers of a schema as they read once it sits at `base` of another document.
 * A schema inside it that has an `$id` of its own keeps counting from itself.
 */
function pointInto(schema: Record<string, unknown>, base: string): void {
    const pending: SchemaSpot[] = [{ path: [], schema, inPlace: false }];

    for (const spot of pending) {
        const { $ref } = spot.schema;

        if (typeof $ref === 'string') {
            spot.schema['$ref'] = $ref.replace(OWN_POINTER, base);
        }

        pending.push(...childSpotsOf(spot).filter((each) => !('$id' in each.schema)));
    }
}

function freeKey(definitions: Map<string, unknown>, name: string): string {
    let key = name;

    for (let next = 2; definitions.has(key); next += 1) {
        key = `${name}-${String(next)}`;
    }

    return key;
}

/** A named schema as it sits among the definitions: without the address it had on its own. */
function embedded(value: unknown, base: string): unknown {
    if (!isRecord(value)) {
        return value;
    }

    delete value['$id'];
    delete value['$schema'];
    pointInto(value, base);

    return value;
}

/** Where the schema of a name is among the definitions, put there the first time it is asked. */
function keyOf(bundle: Bundle, name: string): string | undefined {
    const known = bundle.keys.get(name);

    if (known !== undefined) {
        return known;
    }

    const value = schemaValueOf(bundle.named.get(name) ?? '');

    if (value === undefined) {
        return undefined;
    }

    const key = freeKey(bundle.definitions, name);
    const schema = embedded(value, `#/$defs/${key}`);

    bundle.definitions.set(key, schema);
    bundle.keys.set(name, key);
    bundle.pending.push(schema);

    return key;
}

/** Points each name a schema calls at its definition; one that cannot be read asks for nothing. */
function follow(bundle: Bundle, schema: unknown): void {
    for (const ref of namedRefsOf(schema)) {
        const key = keyOf(bundle, ref.name);

        if (key === undefined) {
            delete ref.schema['$ref'];
            bundle.unresolved.add(ref.name);
        } else {
            ref.schema['$ref'] = `#/$defs/${key}`;
        }
    }
}

function bundled(root: Record<string, unknown>, named: NamedSchemas): ResolvedSchema {
    const own = isRecord(root['$defs']) ? Object.entries(root['$defs']) : [];
    const bundle: Bundle = {
        named,
        definitions: new Map(own),
        keys: new Map(),
        pending: [root],
        unresolved: new Set(),
    };

    // A list walked while it grows: each schema reached is read once, so a cycle ends.
    for (const schema of bundle.pending) {
        follow(bundle, schema);
    }

    const definitions =
        bundle.definitions.size > 0 ? { $defs: Object.fromEntries(bundle.definitions) } : {};

    return {
        text: JSON.stringify({ ...root, ...definitions }),
        unresolved: [...bundle.unresolved],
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

    if (!isRecord(root) || namedRefsOf(root).length === 0) {
        return { text, unresolved: [] };
    }

    return bundled(root, named);
}
