import { degradation, type Degradation, isRecord } from '@mandor/interop-core';
import {
    type APIDocument,
    dereference,
    type ParserOptions,
    validate,
} from '@readme/openapi-parser';
import { upgrade } from '@scalar/openapi-upgrader';
import { parse } from 'yaml';

import { keepCollectionFormats } from './collection-format.js';
import { followedAll, unrollsTooFar, withModelsApart } from './deep-document.js';
import { OpenapiParseError } from './openapi-parse-error.js';
import { withExamplesWritten } from './written-examples.js';

export type ParsedOpenapi = {
    /** OpenAPI 3.1 with every `$ref` followed, except the ones that point back at themselves. */
    document: Record<string, unknown>;
    /** The same document with its references as written: what a schema calls its parts. */
    declared: Record<string, unknown>;
    /** What the document as a whole did that the user should read: a conversion, a warning. */
    notes: Degradation[];
};

// What the specification calls an error and real documents do all the time: a second operation
// with the same id, a path parameter nobody declared. They are read, and said in the notes.
const LENIENT = {
    'array-without-items': 'warning',
    'duplicate-non-request-body-parameters': 'warning',
    'duplicate-operation-id': 'warning',
    'non-optional-path-parameters': 'warning',
    'path-parameters-not-in-parameters': 'warning',
    'path-parameters-not-in-path': 'warning',
} as const;

// A document is data. An external `$ref` is a path or an address someone else chose, and
// following it would read a file or the network on the user's behalf: it stays as written.
const OPTIONS: ParserOptions = {
    resolve: { external: false, file: false },
    validate: {
        // Only the first line of an error reaches the user, and a code frame of a large document
        // costs many times its size in memory.
        errors: { codeFrames: false },
        rules: {
            openapi: LENIENT,
            swagger: { ...LENIENT, 'unknown-required-schema-property': 'warning' },
        },
    },
};

/** Where an OpenAPI document describes an API: the validator asks for an entry in one of them. */
const DESCRIBING = ['paths', 'webhooks', 'components'];

/**
 * The one place that reads the parser. The text becomes data, the data is validated as the
 * document it says it is, and a Swagger 2.0 or OpenAPI 3.0 document is lifted to 3.1 so that
 * everything after this reads one shape.
 */
export async function parseOpenapiDocument(text: string): Promise<ParsedOpenapi> {
    const raw = apiDocumentOf(withExamplesWritten({ ...rawDocumentOf(text) }));

    try {
        // The parser follows every way down to a model: it would not end.
        return unrollsTooFar(raw)
            ? await readApart(raw)
            : await readDocument(raw, raw, followedByParser);
    } catch (error) {
        return await readTooDeep(raw, error);
    }
}

/** A document checked with each of its models alone, and followed here. */
function readApart(raw: APIDocument): Promise<ParsedOpenapi> {
    const apart = apiDocumentOf(withModelsApart({ ...raw }));

    return readDocument(raw, apart, followedByHand);
}

type Follow = (document: APIDocument) => Promise<Record<string, unknown>>;

async function followedByParser(document: APIDocument): Promise<Record<string, unknown>> {
    const followed = await dereference(structuredClone(document), {
        ...OPTIONS,
        // A schema that holds itself stays a reference: followed, it would be a loop in memory.
        dereference: { circular: 'ignore' },
    });

    return { ...followed };
}

/** Out of the parser's reach, so it is followed here. */
function followedByHand(document: APIDocument): Promise<Record<string, unknown>> {
    return Promise.resolve(followedAll({ ...document }));
}

async function readDocument(
    raw: APIDocument,
    checked: APIDocument,
    follow: Follow,
): Promise<ParsedOpenapi> {
    const result = await validate(structuredClone(withSomething(checked)), OPTIONS);

    if (!result.valid) {
        throw new OpenapiParseError(result.errors.map((error) => firstLine(error.message)));
    }

    const declared = upgraded(raw);

    return {
        document: await follow(declared),
        declared: { ...declared },
        notes: [
            ...conversionNotes(result.specification, raw),
            ...result.warnings.map((warning) =>
                degradation('documentWarning', { message: firstLine(warning.message) }),
            ),
        ],
    };
}

/** What runs out of depth is a `RangeError`, of the parser or of the stack. */
async function readTooDeep(raw: APIDocument, error: unknown): Promise<ParsedOpenapi> {
    if (!(error instanceof RangeError)) {
        throw error;
    }

    try {
        return await readApart(raw);
    } catch (deeper) {
        if (!(deeper instanceof RangeError)) {
            throw deeper;
        }

        throw new OpenapiParseError([`The schemas of "${deepestOf(error)}" nest too deeply`]);
    }
}

/** The model or the path the parser was in when it ran out: the news, without the way there. */
function deepestOf(error: RangeError): string {
    const step = /#\/(?:components\/schemas\/|paths\/)?([^/\s]+)/u.exec(error.message)?.[1];

    return step === undefined ? 'the document' : step.replaceAll('~1', '/');
}

/**
 * The validator refuses a document that describes nothing yet, as an empty collection is
 * written. It is still a document: an empty section says the same and is taken.
 */
function withSomething(raw: APIDocument): APIDocument {
    const describesNothing = DESCRIBING.every((part) => isEmpty(Reflect.get(raw, part)));

    if (!('openapi' in raw) || !describesNothing) {
        return raw;
    }

    return apiDocumentOf({ ...raw, components: { schemas: {} } });
}

function isEmpty(part: unknown): boolean {
    return part === undefined || (isRecord(part) && Object.keys(part).length === 0);
}

/**
 * The document lifted to OpenAPI 3.1, the one shape everything after this reads. The upgrader
 * allows a result with no version, which the parser does not read: it is checked like the text.
 */
function upgraded(raw: APIDocument): APIDocument {
    const copy = structuredClone(raw);

    keepCollectionFormats(copy);

    return apiDocumentOf(upgrade(copy, '3.1'));
}

/** What the validator needs from here is that it is an API document; it checks the rest. */
function isApiDocument(value: unknown): value is APIDocument {
    return isRecord(value) && ('openapi' in value || 'swagger' in value);
}

function rawDocumentOf(text: string): APIDocument {
    return apiDocumentOf(parseText(text));
}

function apiDocumentOf(value: unknown): APIDocument {
    if (!isApiDocument(value)) {
        throw new OpenapiParseError([
            'The document is not an OpenAPI or Swagger description: it has no "openapi" or "swagger" field',
        ]);
    }

    return value;
}

function parseText(text: string): unknown {
    try {
        return parse(text, { logLevel: 'error' });
    } catch (error) {
        throw new OpenapiParseError([firstLine(String(error))]);
    }
}

function conversionNotes(
    specification: 'OpenAPI' | 'Swagger' | null,
    raw: APIDocument,
): Degradation[] {
    if (specification === 'Swagger') {
        return [degradation('convertedSwagger')];
    }

    const version: unknown = Reflect.get(raw, 'openapi');

    return typeof version === 'string' && version.startsWith('3.0')
        ? [degradation('convertedOpenapi30')]
        : [];
}

/** The validator draws a frame of the source around each message; the first line is the news. */
function firstLine(message: string): string {
    return message.replace(/\n[\s\S]*$/u, '');
}
