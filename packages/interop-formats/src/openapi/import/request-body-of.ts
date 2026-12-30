import {
    type BodyMapping,
    degradation,
    ExactNumber,
    type InteropRequestBody,
} from '@mandor/interop-core';
import type { RequestBody, RequestFormField, RequestLine } from '@mandor/schema';

import { propertiesOf, propertyNames } from '../document/followed.js';
import { exampleText } from './example-text.js';
import { jsonRecordOf } from './json-record.js';

const NONE: BodyMapping = { body: { type: 'none' }, degradations: [] };

/**
 * The body type a media type reads as. The sample is the document's own text, kept as written: a
 * form is the one place it is split, one row per property, because that is how a form is edited.
 */
export function requestBodyTypeOf(body: InteropRequestBody | undefined): BodyMapping {
    if (body === undefined) {
        return NONE;
    }

    const type = body.contentType.replace(/;.*$/u, '').trim().toLowerCase();
    const ofRows = ROW_BODIES.get(type);

    if (ofRows !== undefined) {
        return whole(ofRows(body));
    }

    const text = textTypeOf(type);

    return text === undefined
        ? {
              ...NONE,
              degradations: [degradation('bodyTypeEmpty', { type: body.contentType })],
          }
        : whole({ type: text, content: body.value });
}

/** The media types whose sample is split into rows, and the body each makes. */
const ROW_BODIES = new Map<string, (body: InteropRequestBody) => RequestBody>([
    ['application/x-www-form-urlencoded', (body) => ({ type: 'urlencoded', fields: rowsOf(body) })],
    ['multipart/form-data', (body) => ({ type: 'form', fields: formRowsOf(body) })],
]);

function whole(body: RequestBody): BodyMapping {
    return { body, degradations: [] };
}

/** The media types that read as a text body, in the order they are asked; the first match wins. */
const TEXT_TYPES: readonly (readonly [RegExp, 'json' | 'xml' | 'text'])[] = [
    [/^(application\/json|.*\+json)$/u, 'json'],
    [/^(application\/xml|text\/xml|.*\+xml)$/u, 'xml'],
    [/^text\//u, 'text'],
];

function textTypeOf(type: string): 'json' | 'xml' | 'text' | undefined {
    return TEXT_TYPES.find(([pattern]) => pattern.test(type))?.[1];
}

/**
 * A row on for each value the sample sends, and one off for each property the schema names and
 * the sample leaves out.
 */
function rowsOf({ value, schema, shape }: InteropRequestBody): RequestLine[] {
    const sent = jsonRecordOf(value);
    const on = Object.entries(sent).flatMap(([key, held]) =>
        itemsOf(held).map((item) => ({ key, value: exampleText(item), enabled: true })),
    );
    const record = jsonRecordOf(shape ?? schema);
    const property = propertiesOf(record);
    // What only the server writes is nothing to send, not even off.
    const off = propertyNames(record)
        .filter((key) => !Object.hasOwn(sent, key) && property(key)['readOnly'] !== true)
        .map((key) => ({ key, value: '', enabled: false }));

    return [...on, ...off];
}

/** A list of plain values is a name sent once for each; anything else is one value. */
function itemsOf(value: unknown): unknown[] {
    const isList = Array.isArray(value) && value.length > 0 && value.every(isPlain);

    return isList ? value : [value];
}

/** A text, a number or a yes: a long number too, which is held apart from its digits. */
function isPlain(value: unknown): boolean {
    return typeof value !== 'object' || value instanceof ExactNumber;
}

/** How a row of a form reads its kind from the `format` its schema gives the property. */
const ROW_KINDS = new Map<unknown, (row: RequestLine) => RequestFormField>([
    ['binary', (row) => ({ ...row, value: '', kind: 'file' })],
]);

function formRowsOf(body: InteropRequestBody): RequestFormField[] {
    const property = propertiesOf(jsonRecordOf(body.shape ?? body.schema));

    const types = new Map(Object.entries(body.partTypes ?? {}));

    return rowsOf(body).map((row) => {
        const { format } = property(row.key);
        const contentType = types.get(row.key);
        const field = (ROW_KINDS.get(format) ?? textRow)(row);

        return contentType === undefined ? field : { ...field, contentType };
    });
}

function textRow(row: RequestLine): RequestFormField {
    return { ...row, kind: 'text' };
}
