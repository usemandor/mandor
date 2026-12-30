import { z } from 'zod';

/** What a field that keeps JSON as text takes: its text, or the JSON itself, a list of anything. */
export const JSON_OR_TEXT = z
    .unknown()
    .meta({ type: ['string', 'object', 'array'], items: {} })
    .pipe(z.union([z.string(), z.looseObject({}), z.array(z.unknown())]));

type JsonOrText = z.output<typeof JSON_OR_TEXT>;

/** The JSON itself as one line of it: a write then lays it out, or keeps it, as it does a text. */
function asText(value: JsonOrText): string {
    return typeof value === 'string' ? value : JSON.stringify(value);
}

/** A field that is JSON whatever else is sent with it: a schema, or a body of type json. */
export const JSON_TEXT = JSON_OR_TEXT.transform(asText);

/**
 * What was sent with the value under `key` as text, for a field that is JSON only when its type
 * says so. A text is kept as written; the JSON itself is refused where the type is no JSON.
 */
export function withJsonAsText<T extends Record<string, unknown>>(
    sent: T,
    key: string,
    isJson: boolean,
    refused: string,
): T {
    const value = sent[key];

    if (typeof value !== 'object' || value === null) {
        return sent;
    }

    if (!isJson) {
        throw new Error(refused);
    }

    return { ...sent, [key]: asText(value as JsonOrText) };
}
