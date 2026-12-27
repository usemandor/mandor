import { isRecord, type InteropResponseExample } from '@mandor/interop-core';

import { asRecord, firstText, recordAt, textAt } from '../document/node-access.js';
import { answersNamed } from '../export/document-responses.js';
import { phraseOfStatus } from '../export/status-phrases.js';
import { exampleText } from './example-text.js';
import { sampleOf } from './map-request-body.js';
import { headerLabels, headersShown } from './response-headers.js';

type MediaEntry = [contentType: string, media: unknown];

/**
 * The responses the document shows: one per example, under the status it answers with, each
 * with the schema of its media type and the headers shown for it. A lone `example` is named by
 * the status, a named one by its own name. A status that shows no example and has a schema gets
 * one, made from the schema: the schema lives in the example, and without one it would have
 * nowhere to stay. A status with neither is an answer with no body. What answers under `default`
 * answers no status.
 */
export function responsesOf(
    operation: Record<string, unknown>,
    document: Record<string, unknown>,
    named: (key: string, contentType: string) => string | undefined = () => undefined,
): InteropResponseExample[] {
    return Object.entries(recordAt(operation, 'responses')).flatMap(([key, response]) => {
        const textOf: SchemaText = (contentType, media) =>
            named(key, contentType) ?? schemaTextOf(media);

        return examplesUnder(key, asRecord(response), { document, textOf });
    });
}

function examplesUnder(
    key: string,
    response: Record<string, unknown>,
    reading: { document: Record<string, unknown>; textOf: SchemaText },
): InteropResponseExample[] {
    const content = Object.entries(recordAt(response, 'content'));
    const shown = content.flatMap(([contentType, media]) =>
        shownOf(key, contentType, asRecord(media), reading.textOf),
    );
    const bodies = shown.length > 0 ? shown : madeUpOf(key, content, reading);
    const examples = [...bodies, ...bodylessOf(key, response, bodies)];

    return described(
        key,
        response,
        examples.map((example) => {
            const headers = headersShown(response, example.name);

            return { ...example, ...(headers !== undefined && { headers }) };
        }),
    );
}

/**
 * The answers with no body: one per name the headers tell and no body does, and one for a status
 * that shows no body at all.
 */
function bodylessOf(
    key: string,
    response: Record<string, unknown>,
    bodies: readonly InteropResponseExample[],
): InteropResponseExample[] {
    const names = headerLabels(response).filter((label) =>
        bodies.every(({ name }) => name !== label),
    );
    const empty = Object.keys(recordAt(response, 'content')).length === 0;
    const alone = empty && names.length === 0 ? [key] : names;

    return alone.map((name) => ({ name, status: statusOf(key), contentType: '', body: '' }));
}

/**
 * The description of the response, kept by its examples: of the only one of them, unless it
 * already says something of its own or it is only its name; of all of them, by the first.
 */
function described(
    key: string,
    response: Record<string, unknown>,
    examples: InteropResponseExample[],
): InteropResponseExample[] {
    const text = firstText(response['description']);
    const [first, ...others] = examples;

    const derived = [phraseOfStatus(key), answersNamed(key, examples)];

    if (text === undefined || first === undefined || derived.includes(text)) {
        return examples;
    }

    if (others.length > 0) {
        return [{ ...first, responseDescription: text }, ...others];
    }

    const field = first.description === undefined ? 'description' : 'responseDescription';

    return [{ ...first, [field]: text }];
}

/** The schema of a media type as the text its examples keep. */
type SchemaText = (contentType: string, media: Record<string, unknown>) => string | undefined;

/** `default` is the key of what answers no status of its own. */
function statusOf(key: string): string {
    if (key === 'default') {
        return '';
    }

    return key;
}

function shownOf(
    key: string,
    contentType: string,
    media: Record<string, unknown>,
    textOf: SchemaText,
): InteropResponseExample[] {
    const schema = textOf(contentType, media);

    return examplesOf(media).map(({ name, value, description }) => ({
        name: name ?? key,
        status: statusOf(key),
        contentType,
        body: exampleText(value),
        ...(description !== undefined && { description }),
        ...(schema !== undefined && { schema }),
    }));
}

type Shown = { name?: string; value: unknown; description?: string | undefined };

function examplesOf(media: Record<string, unknown>): Shown[] {
    const named = Object.entries(recordAt(media, 'examples'))
        .map(([name, example]) => ({
            name,
            value: asRecord(example)['value'],
            description: textAt(asRecord(example), 'description'),
        }))
        .filter((example) => example.value !== undefined);

    return media['example'] === undefined ? named : [{ value: media['example'] }];
}

/** The answer of the first media type with a schema, as the schema describes it; named by its key. */
function madeUpOf(
    key: string,
    content: readonly MediaEntry[],
    { document, textOf }: { document: Record<string, unknown>; textOf: SchemaText },
): InteropResponseExample[] {
    for (const [contentType, media] of content) {
        const schema = asRecord(media)['schema'];
        const text = textOf(contentType, asRecord(media));

        if (isRecord(schema) && text !== undefined) {
            const body = exampleText(sampleOf(schema, document));

            return [{ name: key, status: statusOf(key), contentType, body, schema: text }];
        }
    }

    return [];
}

/**
 * The schema of a media type as the JSON text the example keeps. The empty schema the export
 * leaves where it had none says nothing. The document arrives with its references followed; one
 * that points back at itself stays a reference, and the text keeps it.
 */
function schemaTextOf(media: Record<string, unknown>): string | undefined {
    const schema = media['schema'];

    return isRecord(schema) && Object.keys(schema).length > 0 ? safeJson(schema) : undefined;
}

/** A schema with a loop in it cannot be told as text: it says nothing rather than fail the import. */
function safeJson(schema: Record<string, unknown>): string | undefined {
    try {
        return JSON.stringify(schema, null, 2);
    } catch {
        return undefined;
    }
}
