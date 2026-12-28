import { exactJsonOf, maskNumbers } from '@mandor/interop-core';
import type { MessagePayloadType } from '@mandor/schema';

/**
 * Where a message says the text of its payload when an example cannot say it whole: a JSON one
 * that is no JSON until its variables are resolved, or whose value, written again, is another
 * text, as `10.00` or an id of 64 bits.
 */
export const PAYLOAD_BESIDE = 'x-mandor-payload';

/** How the bytes of a binary message are written, which the standard has no field for. */
export const ENCODING_BESIDE = 'x-mandor-binary-encoding';

/** How the text of an object or a list opens: an example that is that text is no JSON string. */
const OPENS_STRUCTURE = /^\s*[[{]/u;

/** Each string of a JSON text, or the spaces between its words. */
const STRING_OR_SPACES = /("(?:[^"\\]|\\.)*")|\s+/gu;

/** What a document says for the text of a payload; none when it could not say it exactly. */
const VALUE_OF_TEXT: Readonly<Record<MessagePayloadType, (text: string) => unknown>> = {
    binary: String,
    json: wholeJsonOf,
    text: String,
};

/** A JSON text with a number a double cannot hold stays beside, as the text it is. */
function wholeJsonOf(text: string): unknown {
    return maskNumbers(text).text === text ? exactJsonOf(text) : undefined;
}

/** What a message says of its samples: the value of each as an example, or its text beside them. */
export function samplesOfTexts(
    texts: readonly string[],
    type: MessagePayloadType,
): Record<string, unknown> {
    const samples = texts.map((text) => ({ text, value: VALUE_OF_TEXT[type](text) }));
    const examples = samples
        .filter(({ value }) => value !== undefined)
        .map(({ value }) => ({ payload: value }));
    const beside = samples.find(
        ({ text, value }) => value === undefined || !isSameJson(textOfSample(value, type), text),
    );

    return {
        ...(examples.length === 0 ? {} : { examples }),
        ...(beside === undefined ? {} : { [PAYLOAD_BESIDE]: beside.text }),
    };
}

/** The text of the payload a sample is: a JSON one written over several lines, any other its string. */
export function textOfSample(sample: unknown, type: MessagePayloadType): string {
    if (typeof sample === 'string' && (type !== 'json' || OPENS_STRUCTURE.test(sample))) {
        return sample;
    }

    return JSON.stringify(sample, null, 2);
}

/** Whether two texts differ in nothing but the spaces between their words. */
function isSameJson(left: string, right: string): boolean {
    return left.replace(STRING_OR_SPACES, '$1') === right.replace(STRING_OR_SPACES, '$1');
}
