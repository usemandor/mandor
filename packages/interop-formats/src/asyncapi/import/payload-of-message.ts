import {
    type InteropDocument,
    type InteropMessage,
    isRecord,
    maskNumbers,
    shortSchema,
} from '@mandor/interop-core';
import type { MessagePayloadType } from '@mandor/schema';
import { withSchemaToValue } from '@mandor/validate';

import { textOfSample } from '../document/payload-samples.js';

/** One seed: a document read again opens its messages with the samples it had. */
const SEED = 1;

/**
 * The body the item opens with: the sample the document shipped, and when it shipped none, one
 * generated from the schema the message promises — an empty payload made every item open blank
 * with its structure sitting beside it in the schema pane. The generator loads apart: whoever
 * reads the document waits for it first, as `documentToInterop` does.
 */
export function payloadOf(message: InteropMessage | undefined, document: InteropDocument): string {
    const example = message?.examples[0];

    if (example !== undefined) {
        return example;
    }

    const text = sampledSchemaOf(message, document);

    return text === undefined ? '' : sampledPayload(text, message?.payloadType ?? 'json');
}

/** The sample a schema gives a message that shows none; none while the generator is not loaded. */
export function sampledPayload(text: string, type: MessagePayloadType): string {
    const mask = maskNumbers(sampledText(text));
    const sample = sampleOf(mask.text);

    return sample === undefined ? '' : mask.restore(textOfSample(sample, type));
}

/**
 * The schema to draw from: the message's own, or cut short where its models would make the
 * sample endless or long. Only a schema that cites something can.
 */
function sampledText(text: string): string {
    const schema: unknown = text.includes('"$ref"') ? JSON.parse(text) : undefined;
    const short = isRecord(schema) ? shortSchema(schema, schema) : undefined;

    if (short === undefined) {
        return text;
    }

    // The generator reads one schema: the models painted apart go under its definitions.
    return JSON.stringify({ ...short.root, ...short.schema, $defs: short.root['$defs'] });
}

/** The generator is loaded by now, so it answers in this same turn. */
function sampleOf(schema: string): unknown {
    let sample: unknown;

    withSchemaToValue((generate) => {
        sample = JSON.parse(generate(schema, { seed: SEED }));
    });

    return sample;
}

/** The schema a sample of the message is drawn from, with what its models say. */
function sampledSchemaOf(
    message: InteropMessage | undefined,
    document: InteropDocument,
): string | undefined {
    const name = message?.payloadSchema;
    const shape = name === undefined ? undefined : document.payloadSchemas[name]?.shape;

    return shape ?? schemaOf(message, document);
}

/** The text of the schema the message promises, as the document wrote it. */
export function schemaOf(
    message: InteropMessage | undefined,
    document: InteropDocument,
): string | undefined {
    const name = message?.payloadSchema;

    if (name === undefined) {
        return undefined;
    }

    return document.payloadSchemas[name]?.text;
}
