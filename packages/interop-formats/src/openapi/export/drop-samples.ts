import {
    asRecord,
    componentModels,
    type ComponentModels,
    exactJsonText,
    isRecord,
    recordAt,
    writableExample,
} from '@mandor/interop-core';

import { followed } from '../document/followed.js';
import { HTTP_METHODS } from '../http-methods.js';
import { asWritten } from '../import/as-written.js';
import { madeUpValueOf } from '../import/map-request-body.js';
import { responsesOf } from '../import/map-responses.js';
import { bodyExample, exampleValue } from './example-value.js';

type Reading = { document: Record<string, unknown>; calling: ComponentModels['calling'] };

/** A media type that shows one example, and the text an import would open it with without it. */
type Lone = { media: Record<string, unknown>; contentType: string; sampled: string };

/**
 * Takes out each example nobody wrote: the lone one of a body that says what an import makes up
 * from its schema when the document shows none. The schema stays, and reading the document again
 * makes the same one up.
 */
export function dropSamples(document: Record<string, unknown>): void {
    const reading = { document, calling: componentModels(document).calling };
    const operations = Object.values(recordAt(document, 'paths')).flatMap((item) =>
        Object.entries(asRecord(item))
            .filter(([method]) => HTTP_METHODS.includes(method))
            .map(([, operation]) => asRecord(operation)),
    );
    const responses = [
        ...operations.flatMap((operation) => Object.entries(recordAt(operation, 'responses'))),
        ...Object.entries(recordAt(recordAt(document, 'components'), 'responses')),
    ];

    for (const operation of operations) {
        drop(sentSamples(recordAt(operation, 'requestBody'), reading), bodyExample, reading);
    }

    for (const [key, response] of responses) {
        drop(answeredSamples(key, asRecord(response), reading), answered, reading);
    }
}

function answered({ value, contentType }: { value: string; contentType: string }): unknown {
    return exampleValue(value, contentType);
}

/** The media types of a body or a response that show a lone example. */
function shownAlone(holder: Record<string, unknown>): [string, Record<string, unknown>][] {
    return Object.entries(recordAt(holder, 'content'))
        .map(([contentType, media]): [string, Record<string, unknown>] => [
            contentType,
            asRecord(media),
        ])
        .filter(([, media]) => media['example'] !== undefined && media['examples'] === undefined);
}

/** A media type as a document that shows no example would have it. */
function bare(media: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(media).filter(([key]) => key !== 'example'));
}

function sentSamples(body: Record<string, unknown>, { document, calling }: Reading): Lone[] {
    return shownAlone(body).map(([contentType, media]) => {
        const shown = bare(media);
        const requestBody = { ...body, content: { [contentType]: shown } };
        const written = asWritten(requestBody, document, calling);
        const sampled = madeUpValueOf(shown, contentType, { document, written });

        return { media, contentType, sampled };
    });
}

function answeredSamples(
    key: string,
    response: Record<string, unknown>,
    { document, calling }: Reading,
): Lone[] {
    return shownAlone(response).flatMap(([contentType, media]) => {
        const alone = { content: { [contentType]: bare(media) } };
        const written = asWritten(alone, document, calling);
        const made = responsesOf({ responses: { [key]: alone } }, document, () => written);

        return made.map(({ body }) => ({ media, contentType, sampled: body }));
    });
}

type ShownAs = (
    text: { value: string; contentType: string },
    schema: Record<string, unknown>,
) => unknown;

/** Drops each example that says what its sample says, both read as the export reads a text. */
function drop(lone: readonly Lone[], shownAs: ShownAs, { document }: Reading): void {
    for (const { media, contentType, sampled } of lone) {
        const schema = followed(asRecord(media['schema']), document);
        const value = writableExample(shownAs({ value: sampled, contentType }, schema), schema);
        const made = isRecord(media['schema']) && sampled !== '' && value !== undefined;

        if (made && exactJsonText(value) === exactJsonText(media['example'])) {
            delete media['example'];
        }
    }
}
