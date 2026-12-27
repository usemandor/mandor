import { isRecord, type InteropResponseExample } from '@mandor/interop-core';

import { asRecord, recordAt } from '../document/node-access.js';
import { exampleText } from './example-text.js';
import { sampleOf } from './map-request-body.js';

type MediaEntry = [contentType: string, media: unknown];

/**
 * The responses the document shows: one per example, under the status it answers with, each
 * with the schema of its media type. A lone `example` is named by the status, a named one by its
 * own name. A status that shows no example and has a schema gets one, made from the schema: the
 * schema lives in the example, and without one it would have nowhere to stay. A status with
 * neither adds nothing. What answers under `default` answers no status.
 */
export function responsesOf(
    operation: Record<string, unknown>,
    document: Record<string, unknown>,
    named: (key: string, contentType: string) => string | undefined = () => undefined,
): InteropResponseExample[] {
    return Object.entries(recordAt(operation, 'responses')).flatMap(([key, response]) => {
        const content = Object.entries(recordAt(asRecord(response), 'content'));
        const textOf: SchemaText = (contentType, media) =>
            named(key, contentType) ?? schemaTextOf(media);
        const shown = content.flatMap(([contentType, media]) =>
            shownOf(key, contentType, asRecord(media), textOf),
        );

        return shown.length > 0 ? shown : madeUpOf(key, content, { document, textOf });
    });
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

    return examplesOf(media).map(({ name, value }) => ({
        name: name ?? key,
        status: statusOf(key),
        contentType,
        body: exampleText(value),
        ...(schema !== undefined && { schema }),
    }));
}

function examplesOf(media: Record<string, unknown>): { name?: string; value: unknown }[] {
    const named = Object.entries(recordAt(media, 'examples'))
        .map(([name, example]) => ({ name, value: asRecord(example)['value'] }))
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
