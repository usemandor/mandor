import {
    asRecord,
    recordAt,
    followedSchemaText,
    type InteropRequestBody,
} from '@mandor/interop-core';

import { AS_FOLLOWED, describedBy, type Written } from './as-written.js';
import { exampleText } from './example-text.js';
import { mediaText } from './json-text.js';
import { sampleOf, SENT } from './sample-of.js';
import { isXmlType, xmlSample } from './xml-sample.js';

// The type a body is read as when the operation offers several, most readable first.
const PREFERENCE: ((type: string) => boolean)[] = [
    (type) => type.startsWith('application/json'),
    (type) => /\+json\b/u.test(type),
    (type) => type.startsWith('application/xml'),
    (type) => type.startsWith('text/'),
    (type) => type.startsWith('application/x-www-form-urlencoded'),
    (type) => type.startsWith('multipart/form-data'),
];

/** The type an item starts with: the preferred of the ones offered, else the first. */
export function takenTypeOf(types: readonly string[]): string | undefined {
    return PREFERENCE.map((matches) => types.find((type) => matches(type.toLowerCase())))
        .concat(types)
        .find((type) => type !== undefined);
}

/**
 * The body an operation sends, in the one type the item starts with. The sample is the
 * document's own example, else one made from the schema, else nothing: an invented value would
 * pass for the API's.
 */
export function requestBodyOf(
    operation: Record<string, unknown>,
    document: Record<string, unknown>,
    written: Written = AS_FOLLOWED,
): InteropRequestBody | undefined {
    const body = recordAt(operation, 'requestBody');
    const types = Object.keys(recordAt(body, 'content'));
    const contentType = takenTypeOf(types);

    return contentType === undefined
        ? undefined
        : bodyOfType(body, contentType, { document, written });
}

/** What a body says in one of the types it offers. */
function bodyOfType(
    body: Record<string, unknown>,
    contentType: string,
    { document, written }: Pick<Reading, 'document' | 'written'>,
): InteropRequestBody {
    const media = recordAt(recordAt(body, 'content'), contentType);
    const schema = recordAt(media, 'schema');
    const named = written.named(contentType);
    const followed = followedSchemaText(schema, written.root);

    const given = givenOf(media);

    return {
        contentType,
        value: valueOf(given, { contentType, schema, document, written }),
        // The body calls by name the models it takes from the components, when it takes any.
        schema: named ?? followed,
        ...(named !== undefined && { shape: followed }),
        required: body['required'] === true,
        ...partTypesOf(recordAt(media, 'encoding')),
        ...(given === undefined && { madeUp: true as const }),
    };
}

/**
 * The text a media type that shows no example starts with, without the schema the item would
 * keep: writing that one out costs as much as every model the schema reaches.
 */
export function madeUpValueOf(
    media: Record<string, unknown>,
    contentType: string,
    { document, written }: Pick<Reading, 'document' | 'written'>,
): string {
    const schema = recordAt(media, 'schema');

    return valueOf(undefined, { contentType, schema, document, written });
}

/** A list or a range says what the API accepts, not the type a part is sent as. */
const ONE_TYPE = /^[^,*]+\/[^,*]+$/u;

/** The parts whose encoding names one type to send them as. */
function partTypesOf(encoding: Record<string, unknown>): { partTypes?: Record<string, string> } {
    const typed = Object.keys(encoding).flatMap((name) => {
        const contentType = recordAt(encoding, name)['contentType'];

        return typeof contentType === 'string' && ONE_TYPE.test(contentType)
            ? [[name, contentType] as const]
            : [];
    });

    return typed.length === 0 ? {} : { partTypes: Object.fromEntries(typed) };
}

type Reading = {
    contentType: string;
    schema: Record<string, unknown>;
    document: Record<string, unknown>;
    written: Written;
};

/** The example the document shows of a body, the one of the media type first. */
function givenOf(media: Record<string, unknown>): unknown {
    const named = Object.values(recordAt(media, 'examples')).map(
        (example) => asRecord(example)['value'],
    );

    return [media['example'], named[0]].find((value) => value !== undefined);
}

/** The text the body starts with, written in the type it goes as. */
function valueOf(given: unknown, reading: Reading): string {
    const { contentType, schema, document, written } = reading;

    if (isXmlType(contentType) && typeof given !== 'string') {
        const declared = written.schema(contentType) ?? schema;
        const xml = xmlSample(declared, written.root ?? document, { value: given, ...SENT });

        return xml ?? exampleText(given);
    }

    // An example of null is an example: only its absence asks for a sample.
    const value = given === undefined ? sampled(reading) : given;

    return mediaText(value, contentType, schema, document);
}

function sampled({ contentType, schema, document, written }: Reading): unknown {
    return Object.keys(schema).length > 0
        ? sampleOf({ schema, root: document }, describedBy(written, contentType), SENT)
        : undefined;
}
