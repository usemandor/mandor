// isolation-policy: counts compilations, so no other file may have read a document before.
import { createRequire } from 'node:module';

import { DiagnosticSeverity, Parser } from '@asyncapi/parser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { parseAsyncapiDocument } from '../../../src/asyncapi/document/parse-asyncapi-document.js';
import { SpecCompiledOnceParser } from '../../../src/asyncapi/document/spec-compiled-once-parser.js';

/** The `ajv` the schema function of spectral compiles with, as the parser loads it. */
const fromParser = createRequire(createRequire(import.meta.url).resolve('@asyncapi/parser'));
const fromFunctions = createRequire(fromParser.resolve('@stoplight/spectral-functions'));
const Ajv = fromFunctions('ajv') as {
    prototype: { compile: (schema: { $id?: string }) => unknown };
};

/** The function the library gives the two rules that hold a document against its schema. */
const { documentStructure } = fromParser('./ruleset/functions/documentStructure') as {
    documentStructure: unknown;
};

/** A collector the test drives: what it holds stays until it says otherwise. */
const held: HeldRef<object>[] = [];

class HeldRef<T extends object> {
    private value: T | undefined;

    constructor(value: T) {
        this.value = value;
        held.push(this);
    }

    deref(): T | undefined {
        return this.value;
    }

    collect(): void {
        this.value = undefined;
    }
}

type Rules = { ruleset: { rules: Record<string, { then: { function: unknown }[] }> } };

function schemaFunctionsOf(parser: Parser): unknown[] {
    const { rules } = (Reflect.get(parser, 'spectral') as Rules).ruleset;

    return ['asyncapi-document-resolved', 'asyncapi-document-unresolved'].flatMap(
        (name) => rules[name]?.then.map((one) => one.function) ?? [],
    );
}

function documentOf(version: string): string {
    return JSON.stringify({ asyncapi: version, info: { title: 't', version: '1' }, channels: {} });
}

/** A document of `version` the standard refuses: its title is a number and a channel is not one. */
function refusedOf(version: string): string {
    return JSON.stringify({ asyncapi: version, info: { title: 1 }, channels: { c: { nope: 1 } } });
}

async function messagesOf(text: string): Promise<string[]> {
    const { diagnostics } = await new Parser().parse(text);

    return diagnostics
        .filter((one) => one.severity.valueOf() === DiagnosticSeverity.Error.valueOf())
        .map((diagnostic) => diagnostic.message);
}

/** The schemas of the standard compiled while `versions` were read one after another. */
async function compiledBy(parser: Parser, versions: string[]): Promise<string[]> {
    const compile = vi.spyOn(Ajv.prototype, 'compile');

    for (const version of versions) {
        await parser.parse(documentOf(version));
    }

    const schemas = compile.mock.calls
        .map(([schema]) => schema.$id ?? '')
        .filter((id) => id.includes('asyncapi-'));

    compile.mockRestore();

    return schemas;
}

beforeEach(() => {
    vi.stubGlobal('WeakRef', HeldRef);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('SpecCompiledOnceParser', () => {
    it('compiles the schema of the standard once for each version', async () => {
        const parser = new SpecCompiledOnceParser();

        const schemas = await compiledBy(parser, ['3.0.0', '2.6.0', '3.0.0', '2.6.0']);

        // Each version has two: the document with its references followed, and as written.
        expect(schemas).toHaveLength(4);
    });

    it('lets the compiled schemas go with the collector, and compiles them again', async () => {
        const parser = new SpecCompiledOnceParser();

        await parser.parse(documentOf('3.0.0'));

        for (const each of held) {
            each.collect();
        }

        await expect(compiledBy(parser, ['3.0.0'])).resolves.toHaveLength(2);
    });

    it('leaves the parsers of the library as they were', () => {
        const before = schemaFunctionsOf(new Parser());

        new SpecCompiledOnceParser();

        expect(before).toEqual([documentStructure, documentStructure]);
        expect(schemaFunctionsOf(new Parser())).toEqual(before);
    });

    it('refuses a document in the words of the library, however many came before', async () => {
        for (const version of ['3.0.0', '2.6.0', '3.0.0']) {
            const expected = await messagesOf(refusedOf(version));

            await expect(parseAsyncapiDocument(refusedOf(version))).rejects.toMatchObject({
                problems: expected,
            });
        }
    });
});
