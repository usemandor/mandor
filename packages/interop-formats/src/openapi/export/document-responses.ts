import { type InteropResponseExample, parsedSchema } from '@mandor/interop-core';

import { exampleValue } from './example-value.js';
import { asWritten, type Hoisted } from './schema-components.js';
import { phraseOfStatus } from './status-phrases.js';

/** The key OpenAPI gives the response that answers no code of its own. */
const UNSAID_KEY = 'default';

const HTTP_CODE = /^[1-5]\d\d$/u;
const CODE_RANGE = /^[1-5]xx$/iu;

/** The responses grouped by a key, in the order the first of each group came. */
function groupedBy(
    responses: readonly InteropResponseExample[],
    keyOf: (response: InteropResponseExample) => string,
): Map<string, InteropResponseExample[]> {
    const groups = new Map<string, InteropResponseExample[]>();

    for (const response of responses) {
        groups.set(keyOf(response), [...(groups.get(keyOf(response)) ?? []), response]);
    }

    return groups;
}

/**
 * The responses by status and type: the answer the status names alone as its example, the named
 * ones as a map. Each media type carries the schema its examples answer to.
 */
export function responsesOf(
    responses: readonly InteropResponseExample[],
    hoisted: Hoisted = asWritten,
): Record<string, unknown> | undefined {
    const byKey = groupedBy(responses, (response) => responseKeyOf(response.status));

    if (byKey.size === 0) {
        return undefined;
    }

    return Object.fromEntries(
        [...byKey].map(([key, group]) => [
            key,
            { description: descriptionOf(key, group), content: contentOf(key, group, hoisted) },
        ]),
    );
}

/**
 * What a response says of itself, which the format asks for: the name of its example when it is
 * the only one and has one of its own, else the phrase of its status. An import reads none of it
 * back, so nothing appears that nobody wrote.
 */
function descriptionOf(key: string, group: readonly InteropResponseExample[]): string {
    const [first] = group;
    const unnamed = [undefined, '', key, first?.status, UNSAID_KEY];

    return group.length === 1 && !unnamed.includes(first?.name)
        ? (first?.name ?? '')
        : phraseOfStatus(key);
}

/** A code, a range of codes, or `default` for anything else, no status included. */
function responseKeyOf(status: string): string {
    if (HTTP_CODE.test(status)) {
        return status;
    }

    return CODE_RANGE.test(status) ? status.toUpperCase() : UNSAID_KEY;
}

/** No status at all, or the word a Bruno import leaves where there was none. */
function isUnsaid(status: string): boolean {
    return status === '' || status === UNSAID_KEY;
}

function contentOf(
    key: string,
    group: readonly InteropResponseExample[],
    hoisted: Hoisted,
): Record<string, unknown> {
    return Object.fromEntries(
        [...groupedBy(group, (response) => response.contentType)].map(([contentType, media]) => [
            contentType,
            mediaTypeOf({ key, contentType, hoisted }, media),
        ]),
    );
}

/**
 * The schema the examples of one media type answer to: the open schema when none wrote one or
 * none can be read, the one they share, and any of them when the examples answer to different
 * shapes — the params they send tell them apart, and a document has one schema per media type.
 */
function schemaOf(
    media: readonly InteropResponseExample[],
    hoisted: Hoisted,
): Record<string, unknown> {
    const parsed = media.flatMap((response) => {
        const schema = parsedSchema(response.schema);

        return schema === undefined ? [] : [hoisted(schema)];
    });
    const distinct = [...new Map(parsed.map((schema) => [JSON.stringify(schema), schema]))];

    if (distinct.length > 1) {
        return { oneOf: distinct.map(([, schema]) => schema) };
    }

    return distinct[0]?.[1] ?? {};
}

/**
 * The answer that says nothing of itself: the only one of its type, named after its status, under
 * the key that says that status or says there is none.
 */
function isBare(response: InteropResponseExample, key: string): boolean {
    const { name, status } = response;

    return (name === status || name === key) && (status === key || isUnsaid(status));
}

/** The name in the map: a status the key cannot say stays in it. */
function labelOf(response: InteropResponseExample, key: string): string {
    const { name, status } = response;
    const label = name === '' ? 'response' : name;

    if (key !== UNSAID_KEY || isUnsaid(status) || name === status) {
        return label;
    }

    return `${label} (${status})`;
}

/** The first of the label and its numbered forms that no example took: none is written over. */
function freeLabel(label: string, taken: ReadonlyMap<string, unknown>): string {
    let counter = 1;
    let free = label;

    while (taken.has(free)) {
        counter += 1;
        free = `${label} ${String(counter)}`;
    }

    return free;
}

/** Where a media type stands: the key of its response, its type and where schemas go. */
type MediaKind = { key: string; contentType: string; hoisted: Hoisted };

/** One media type of a response: the answer the status names alone as its example, the named ones as a map. */
function mediaTypeOf(
    { key, contentType, hoisted }: MediaKind,
    media: readonly InteropResponseExample[],
): Record<string, unknown> {
    const schema = schemaOf(media, hoisted);
    const lone = media.length === 1 ? media[0] : undefined;

    if (lone !== undefined && isBare(lone, key)) {
        return { schema, example: exampleValue(lone.body, contentType) };
    }

    const examples = new Map<string, unknown>();

    for (const response of media) {
        examples.set(freeLabel(labelOf(response, key), examples), {
            value: exampleValue(response.body, contentType),
        });
    }

    return { schema, examples: Object.fromEntries(examples) };
}
