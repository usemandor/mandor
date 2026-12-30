import {
    asRecord,
    firstText,
    recordAt,
    textAt,
    followedSchemaText,
    isRecord,
    type InteropResponseExample,
} from '@mandor/interop-core';

import { answersNamed, answersSaid } from '../export/document-responses.js';
import { phraseOfStatus } from '../export/status-phrases.js';
import { AS_FOLLOWED, describedBy, type Written } from './as-written.js';
import { exampleText } from './example-text.js';
import { mediaText } from './json-text.js';
import { headerLabels, headersShown } from './response-headers.js';
import { ANSWERED, sampleOf } from './sample-of.js';
import { isXmlType, xmlSample } from './xml-sample.js';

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
    writtenAt: (key: string) => Written = () => AS_FOLLOWED,
): InteropResponseExample[] {
    return Object.entries(recordAt(operation, 'responses')).flatMap(([key, response]) => {
        const written = writtenAt(key);
        const textOf: SchemaText = (contentType, media) =>
            written.named(contentType) ??
            followedSchemaText(recordAt(media, 'schema'), written.root, 2);

        return examplesUnder(key, asRecord(response), { document, written, textOf });
    });
}

type Reading = { document: Record<string, unknown>; written: Written; textOf: SchemaText };

/** A value of a response as the text of its type. */
function bodyText(
    value: unknown,
    contentType: string,
    media: Record<string, unknown>,
    { document, written }: Reading,
): string {
    if (isXmlType(contentType) && typeof value !== 'string') {
        const declared = written.schema(contentType) ?? recordAt(media, 'schema');

        const xml = xmlSample(declared, written.root ?? document, { value, ...ANSWERED });

        return xml ?? exampleText(value);
    }

    return mediaText(value, contentType, recordAt(media, 'schema'), document);
}

function examplesUnder(
    key: string,
    response: Record<string, unknown>,
    reading: Reading,
): InteropResponseExample[] {
    const content = Object.entries(recordAt(response, 'content'));
    // Each type the response offers is an answer of its own, shown or made up from its schema.
    const bodies = content.flatMap(([contentType, media]) => {
        const shown = shownOf(key, contentType, asRecord(media), reading);

        return shown.length > 0 ? shown : madeUpOf(key, [contentType, media], reading);
    });
    const examples = [...bodies, ...bodylessOf(key, response, bodies)];

    const headed = examples.map((example) => {
        const headers = headersShown(response, example.name, reading.written);

        return { ...example, ...(headers !== undefined && { headers }) };
    });

    return described(key, response, asShared(key, headed, reading.written.component));
}

/** The lone answer of a response of the components is the shared response of that name. */
function asShared(
    key: string,
    examples: InteropResponseExample[],
    component: string | undefined,
): InteropResponseExample[] {
    const [only, ...others] = examples;

    if (component === undefined || only === undefined || others.length > 0) {
        return examples;
    }

    // Its status is the key it is called under, `default` included.
    return [{ ...only, name: component, status: key, shared: component }];
}

/**
 * The answers with no body: one per name the headers tell and no body does. A status that shows no
 * body at all is one too, or one per type it offers: a file is told by its type alone, and the
 * response stays with its words.
 */
function bodylessOf(
    key: string,
    response: Record<string, unknown>,
    bodies: readonly InteropResponseExample[],
): InteropResponseExample[] {
    const names = headerLabels(response).filter((label) =>
        bodies.every(({ name }) => name !== label),
    );
    const types = bodies.length === 0 ? Object.keys(recordAt(response, 'content')) : [];
    const bare = (name: string, contentType = ''): InteropResponseExample => ({
        name,
        status: statusOf(key),
        contentType,
        body: '',
    });

    if (names.length > 0) {
        return names.map((name) => bare(name, types[0]));
    }

    if (types.length > 0) {
        return types.map((contentType) => bare(key, contentType));
    }

    return bodies.length === 0 ? [bare(key)] : [];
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

    // What an export writes for a response nobody described, which is said again on its own.
    const derived = [phraseOfStatus(key), answersNamed(key, examples), answersSaid(examples)];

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
    reading: Reading,
): InteropResponseExample[] {
    const schema = reading.textOf(contentType, media);

    return examplesOf(media).map(({ name, value, description }) => ({
        name: name ?? key,
        status: statusOf(key),
        contentType,
        body: bodyText(value, contentType, media, reading),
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

/**
 * The answer a media type that shows none makes by itself: its value as the schema describes it,
 * or no value for a file, which has no text to make up. None without a schema that tells either.
 */
function madeUpOf(
    key: string,
    [contentType, media]: MediaEntry,
    reading: Reading,
): InteropResponseExample[] {
    const schema = asRecord(media)['schema'];
    const text = isRecord(schema) ? reading.textOf(contentType, asRecord(media)) : undefined;

    if (!isRecord(schema) || text === undefined) {
        return [];
    }

    const followed = { schema, root: reading.document };
    const made =
        isFile(schema) || isXmlType(contentType)
            ? undefined
            : sampleOf(followed, describedBy(reading.written, contentType), ANSWERED);
    const body = isFile(schema) ? '' : bodyText(made, contentType, asRecord(media), reading);

    const answer = { name: key, status: statusOf(key), contentType, body, schema: text };

    return [{ ...answer, madeUp: true }];
}

/** A schema of bytes: what answers to it is a file, and no text stands for it. */
function isFile(schema: Record<string, unknown>): boolean {
    return schema['format'] === 'binary' || schema['contentMediaType'] !== undefined;
}
