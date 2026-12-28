import type { MessageInterface } from '@asyncapi/parser';
import {
    claimPayloadSchema,
    type InteropMessage,
    type InteropPayloadSchema,
    isRecord,
} from '@mandor/interop-core';
import { BINARY_ENCODINGS, type MessagePayloadType } from '@mandor/schema';

import { CONTENT_TYPES, payloadTypeOfContent } from '../document/content-types.js';
import { stripParserNotes } from '../document/parser-notes.js';
import { ENCODING_BESIDE, PAYLOAD_BESIDE, textOfSample } from '../document/payload-samples.js';
import { plainExtras, plainSchema } from '../document/schema-format.js';
import { unknownKeys } from '../document/unknown-keys.js';

// `$ref` is how the source document pointed at content held elsewhere; the content arrives
// resolved, and where it used to live is addressing, not something the item should keep.
// `schemaFormat` is the older specification's word for how the payload is written: it goes with it.
const KNOWN = [
    'payload',
    'schemaFormat',
    'name',
    'examples',
    'messageId',
    '$ref',
    PAYLOAD_BESIDE,
    ENCODING_BESIDE,
];

/** What an example says of itself beside the payload: one with nothing else shows no payload. */
const EXAMPLE_NOTES = new Set(['headers', 'name', 'summary']);

/** What the parser calls a message the document left with no name. */
const ANONYMOUS = /^<anonymous-message-\d+>$/;

/**
 * The message an operation carries. Its payload schema is registered under the message's own
 * name and the message points at it — that pointer is what the writer of the item turns into
 * the embedded `schema` key, copied whole, once per message that uses it.
 */
export function messageOf(
    message: MessageInterface,
    rawMessage: Record<string, unknown> | undefined,
    fallbackName: string,
    payloadSchemas: Record<string, InteropPayloadSchema>,
): InteropMessage {
    const name = nameOf(message) ?? fallbackName;
    const payload = message.payload();
    const contentType = message.contentType();
    const type = payloadTypeOfContent(contentType);
    const examples = [...payloadBeside(rawMessage), ...examplesOf(message, type)];

    return {
        name,
        // The sample the document shipped is what the item opens with on the way back: the
        // workspace reads this field as the body, and an absent one would read as an empty one.
        payload: examples[0],
        payloadType: payload === undefined && contentType === undefined ? undefined : type,
        payloadSchema:
            payload === undefined
                ? undefined
                : claimPayloadSchema(payloadSchemas, name, {
                      text: schemaText(payload.json(), rawMessage),
                      extras: {},
                  }),
        headers: undefined,
        examples,
        ...encodingBeside(rawMessage),
        extras: rawMessage === undefined ? {} : plainExtras(extrasOf(rawMessage, type)),
    };
}

function schemaText(json: unknown, rawMessage: Record<string, unknown> | undefined): string {
    const schema = plainSchema(stripParserNotes(json), rawMessage?.['schemaFormat']);

    return JSON.stringify(schema, null, 2);
}

/** The name a message says, or the key it is written under. */
function nameOf(message: MessageInterface): string | undefined {
    // The model types name() and id() as always-present, but at runtime either can come back
    // empty: a message resolved from `components` has no name, an inline one has no id.
    const candidates: unknown[] = [message.name(), message.id()];

    return candidates.find(
        (each): each is string => typeof each === 'string' && each !== '' && !ANONYMOUS.test(each),
    );
}

/**
 * What the message carries that no mapping claimed. The content type is claimed when it is the
 * one that says the way the payload is read; any other rides along as it came.
 */
function extrasOf(
    rawMessage: Record<string, unknown>,
    type: MessagePayloadType,
): Record<string, unknown> {
    const extras = unknownKeys(rawMessage, KNOWN);

    return extras['contentType'] === CONTENT_TYPES[type]
        ? Object.fromEntries(Object.entries(extras).filter(([key]) => key !== 'contentType'))
        : extras;
}

/** How the bytes of a binary message are written, which the standard has no field for. */
function encodingBeside(
    rawMessage: Record<string, unknown> | undefined,
): Pick<InteropMessage, 'binaryEncoding'> {
    const said = BINARY_ENCODINGS.find((each) => each === rawMessage?.[ENCODING_BESIDE]);

    return said === undefined ? {} : { binaryEncoding: said };
}

/** The text of a payload no example could say, which is what the item opens with. */
function payloadBeside(rawMessage: Record<string, unknown> | undefined): string[] {
    const text = rawMessage?.[PAYLOAD_BESIDE];

    return typeof text === 'string' ? [text] : [];
}

function examplesOf(message: MessageInterface, type: MessagePayloadType): string[] {
    return message
        .examples()
        .map((example) => stripParserNotes(example.json()))
        .filter(showsPayload)
        .map((example) => textOfSample(payloadShownBy(example), type));
}

function showsPayload(example: unknown): boolean {
    return !isRecord(example) || Object.keys(example).some((key) => !EXAMPLE_NOTES.has(key));
}

/** The payload of an example, which wraps it; an older document writes the payload alone. */
function payloadShownBy(example: unknown): unknown {
    return isRecord(example) && 'payload' in example ? example['payload'] : example;
}
