import { describe, expect, it } from 'vitest';

import { BUNDLE_FORMAT, WORKSPACE_SCHEMA_ID } from '../../src/bundle/bundle-format.js';
import {
    workspaceJsonSchema,
    workspaceJsonSchemaText,
} from '../../src/bundle/workspace-json-schema.js';

type Json = Record<string, unknown>;

const REFERENCE = /^#\/definitions\/(?<name>.+)$/u;

function isJson(value: unknown): value is Json {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The object a key holds; a schema without it cannot be read on, so the test stops there. */
function objectAt(holder: unknown, key: string): Json {
    const found = isJson(holder) ? holder[key] : undefined;

    if (!isJson(found)) {
        throw new Error(`the schema holds no object under "${key}"`);
    }

    return found;
}

/** The branches the root offers, one per app. */
function branches(): Json[] {
    const options = workspaceJsonSchema()['oneOf'];

    if (!Array.isArray(options) || !options.every(isJson)) {
        throw new Error('the root of the schema is not a choice between objects');
    }

    return options;
}

/** Every value of a `$ref` anywhere under `value`. */
function referencesIn(value: unknown): string[] {
    if (Array.isArray(value)) {
        return value.flatMap(referencesIn);
    }

    if (!isJson(value)) {
        return [];
    }

    const own = typeof value['$ref'] === 'string' ? [value['$ref']] : [];

    return [...own, ...Object.values(value).flatMap(referencesIn)];
}

/** The kind an object names when it is the envelope of an item: a `kind` that comes with a `body`. */
function kindOfItem(node: Json): string[] {
    const kind = isJson(node['properties']) ? node['properties']['kind'] : undefined;
    const hasBody = isJson(node['properties']) && 'body' in node['properties'];

    return hasBody && isJson(kind) && typeof kind['const'] === 'string' ? [kind['const']] : [];
}

/** The kinds of item under a node, following each reference to the definition it points at once. */
function kindsUnder(node: unknown, definitions: Json, seen = new Set<string>()): string[] {
    if (Array.isArray(node)) {
        return node.flatMap((each) => kindsUnder(each, definitions, seen));
    }

    if (!isJson(node)) {
        return [];
    }

    const reference = typeof node['$ref'] === 'string' ? REFERENCE.exec(node['$ref']) : null;
    const name = reference?.groups?.['name'];
    const followed =
        name === undefined || seen.has(name)
            ? []
            : kindsUnder(definitions[name], definitions, seen.add(name));
    const inside = Object.values(node).flatMap((each) => kindsUnder(each, definitions, seen));

    return [...kindOfItem(node), ...followed, ...inside];
}

/** Every pattern the schema holds, at any depth. */
function patternsOf(node: unknown): string[] {
    if (Array.isArray(node)) {
        return node.flatMap(patternsOf);
    }

    if (typeof node !== 'object' || node === null) {
        return [];
    }

    const own = 'pattern' in node && typeof node.pattern === 'string' ? [node.pattern] : [];

    return [...own, ...Object.values(node).flatMap(patternsOf)];
}

describe('workspaceJsonSchema', () => {
    it('says it is a schema of Draft 7 and which one, by the address it is published at', () => {
        const schema = workspaceJsonSchema();

        expect(schema['$schema']).toBe('http://json-schema.org/draft-07/schema#');
        expect(schema['$id']).toBe(WORKSPACE_SCHEMA_ID);
        expect(schema['title']).toBe('Mandor workspace file');
        expect(typeof schema['description']).toBe('string');
    });

    it('says its patterns are regular expressions of ECMA-262 read with the u flag', () => {
        const schema = workspaceJsonSchema();
        const patterns = patternsOf(schema);

        expect(schema['description']).toContain(
            'Its patterns are regular expressions of ECMA-262 read with the u flag',
        );
        // Draft 7 asks for ECMA-262 and leaves the flag out: the description does not lend it the flag.
        expect(schema['description']).toContain('Draft 7 asks for ECMA-262 and not for the flag');
        expect(schema['description']).not.toContain('as JSON Schema defines them');
        expect(patterns.some((pattern) => pattern.includes('\\p{'))).toBe(true);
        expect(() => patterns.map((pattern) => new RegExp(pattern, 'u'))).not.toThrow();
    });

    it('names every rule about a value that it cannot say and the reader checks', () => {
        expect(workspaceJsonSchema()['description']).toContain(
            '(the name of a doc, the url of a connection, the order of the waits of a retry)',
        );
    });

    /** A document that points at another file cannot be copied alone into an editor or a pipeline. */
    it('is one document: every reference stays inside it', () => {
        const references = referencesIn(workspaceJsonSchema());

        expect(references.length).toBeGreaterThan(0);
        expect(references.filter((reference) => !reference.startsWith('#'))).toEqual([]);
    });

    it('holds the folders that hang from folders as definitions the references point at', () => {
        const definitions = objectAt(workspaceJsonSchema(), 'definitions');
        const named = referencesIn(workspaceJsonSchema()).map(
            (reference) => REFERENCE.exec(reference)?.groups?.['name'],
        );

        expect(named.filter((name) => name === undefined || !(name in definitions))).toEqual([]);
    });

    it('is the same text on every call, so a file written from it can be compared', () => {
        expect(workspaceJsonSchemaText()).toBe(workspaceJsonSchemaText());
        expect(workspaceJsonSchemaText().endsWith('}\n')).toBe(true);
        expect(JSON.parse(workspaceJsonSchemaText())).toEqual(workspaceJsonSchema());
    });

    it('offers one branch per app, each with the one version this build writes', () => {
        const offered = branches().map((branch) => objectAt(branch, 'properties'));

        expect(offered.map((properties) => objectAt(properties, 'app')['const'])).toEqual([
            'sync',
            'async',
        ]);
        expect(offered.map((properties) => objectAt(properties, 'formatVersion')['const'])).toEqual(
            [BUNDLE_FORMAT, BUNDLE_FORMAT],
        );
    });

    /** What a file lists beyond the kinds its app opens is a file the app refuses. */
    it('lists in each branch only the kinds of item its app opens', () => {
        const definitions = objectAt(workspaceJsonSchema(), 'definitions');
        const [sync, async] = branches().map((branch) => kindsUnder(branch, definitions));

        expect(new Set(sync)).toEqual(new Set(['request', 'graphql', 'grpc']));
        expect(new Set(async)).toEqual(
            new Set(['message', 'socketio', 'operation', 'mqtt', 'stomp', 'grpc-message']),
        );
    });

    it('lists the connections in the branch of Realtime alone', () => {
        const [sync, async] = branches().map((branch) => objectAt(branch, 'properties'));

        expect(Object.keys(sync ?? {})).not.toContain('connections');
        expect(Object.keys(async ?? {})).toContain('connections');
    });

    /** The reader ignores a key it does not know, so the contract must not forbid one. */
    it('lets a key it does not know through, as the reader does', () => {
        const [sync] = branches();

        expect(sync?.['additionalProperties']).toBeUndefined();
    });
});
