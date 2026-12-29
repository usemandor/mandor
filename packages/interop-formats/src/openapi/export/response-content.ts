import {
    type Hoisted,
    exactJsonText,
    type InteropResponseExample,
    parsedSchema,
    writableExample,
} from '@mandor/interop-core';

import { exampleValue, readSchema } from './example-value.js';
import type { LabelledResponse } from './response-headers.js';

/** The key OpenAPI gives the response that answers no code of its own. */
export const UNSAID_KEY = 'default';

/** The codes HTTP gives no body to. */
const BODYLESS = /^(?:204|304|1\d\d|1XX)$/u;

/** The answers of one code: its key, where schemas go and what each one tells of itself. */
export type CodeContent = {
    key: string;
    hoisted: Hoisted;
    told: (response: InteropResponseExample) => string | undefined;
};

/** Each answer under the name it goes by, one name for one answer across its whole code. */
export function labelledOf(
    key: string,
    group: readonly InteropResponseExample[],
): LabelledResponse[] {
    const taken = new Set<string>();

    return group.map((response) => {
        const label = freeLabel(labelOf(response, key), taken);

        taken.add(label);

        return { response, label };
    });
}

/** The type the apps give an answer on their own: with nothing in it, it says nothing. */
const FILLED_IN = 'application/json';

/**
 * The body of the answers of one code, by media type. None for a code that carries no body, nor
 * for answers that say nothing of one: no text, no schema and no type of their own.
 */
export function contentOf(
    code: CodeContent,
    labelled: readonly LabelledResponse[],
): Record<string, unknown> | undefined {
    const saying = BODYLESS.test(code.key) ? [] : labelled.filter(saysABody);
    const byType = new Map<string, LabelledResponse[]>();

    for (const answer of saying) {
        const { contentType } = answer.response;

        byType.set(contentType, [...(byType.get(contentType) ?? []), answer]);
    }

    if (byType.size === 0) {
        return undefined;
    }

    return Object.fromEntries(
        [...byType].map(([contentType, media]) => [
            contentType,
            mediaTypeOf(code, contentType, media),
        ]),
    );
}

/** No status at all, or the word a Bruno import leaves where there was none. */
function isUnsaid(status: string): boolean {
    return status === '' || status === UNSAID_KEY;
}

function saysABody({ response }: LabelledResponse): boolean {
    const { contentType } = response;

    return holdsSomething(response) || (contentType !== '' && contentType !== FILLED_IN);
}

function holdsSomething({ body, schema }: InteropResponseExample): boolean {
    return body !== '' || parsedSchema(schema) !== undefined;
}

/**
 * The schema the examples of one media type answer to: the open schema when none wrote one or
 * none can be read, the one they share, and any of them when the examples answer to different
 * shapes: a document has one schema per media type, and one shape may hold another, so an
 * example may well answer to several.
 */
function schemaOf(media: readonly LabelledResponse[], hoisted: Hoisted): Record<string, unknown> {
    const parsed = media.flatMap(({ response }) => {
        const schema = parsedSchema(response.schema);

        return schema === undefined ? [] : [hoisted(schema)];
    });
    const distinct = [...new Map(parsed.map((schema) => [exactJsonText(schema), schema]))];

    if (distinct.length > 1) {
        return { anyOf: distinct.map(([, schema]) => schema) };
    }

    return distinct[0]?.[1] ?? {};
}

/**
 * The answer that says nothing of itself: the only one of its type, named after its status, under
 * the key that says that status or says there is none.
 */
function isBare({ response, label }: LabelledResponse, key: string): boolean {
    const { name, status } = response;

    return (
        label === name && (name === status || name === key) && (status === key || isUnsaid(status))
    );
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
function freeLabel(label: string, taken: ReadonlySet<string>): string {
    let counter = 1;
    let free = label;

    while (taken.has(free)) {
        counter += 1;
        free = `${label} ${String(counter)}`;
    }

    return free;
}

/**
 * One media type of a response: the answer the status names alone as its example, the named ones
 * as a map, which is also where each one says what it is.
 */
function mediaTypeOf(
    { key, hoisted, told }: CodeContent,
    contentType: string,
    media: readonly LabelledResponse[],
): Record<string, unknown> {
    const schema = schemaOf(media, hoisted);
    const [lone, ...others] = media;

    // A file: its type is all there is to say of it.
    if (media.every(({ response }) => !holdsSomething(response))) {
        return {};
    }

    if (lone !== undefined && others.length === 0 && isBare(lone, key)) {
        if (told(lone.response) === undefined) {
            const value = shownBy(lone.response, contentType, hoisted);

            return { schema, ...(value !== undefined && { example: value }) };
        }
    }

    const examples = media.flatMap(({ response, label }) => {
        const description = told(response);
        const value = shownBy(response, contentType, hoisted);
        const example = {
            ...(description !== undefined && { description }),
            ...(value !== undefined && { value }),
        };

        return Object.keys(example).length === 0 ? [] : [[label, example] as const];
    });

    return {
        schema,
        ...(examples.length > 0 && { examples: Object.fromEntries(examples) }),
    };
}

/** What an answer shows of itself; nothing when a variable left in it breaks its schema. */
function shownBy(
    { body, schema }: InteropResponseExample,
    contentType: string,
    hoisted: Hoisted,
): unknown {
    return body === ''
        ? undefined
        : writableExample(exampleValue(body, contentType), readSchema(schema, hoisted));
}
