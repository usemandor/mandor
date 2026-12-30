import {
    firstText,
    asWritten,
    type Hoisted,
    type InteropResponseExample,
} from '@mandor/interop-core';
import { HTTP_STATUS_PHRASES } from '@mandor/schema';

import { contentOf, labelledOf, UNSAID_KEY } from './response-content.js';
import { headersOfResponse } from './response-headers.js';
import { phraseOfStatus } from './status-phrases.js';

/** Where the responses a document shares are, as a `$ref` calls one. */
export const RESPONSE_COMPONENTS = '#/components/responses/';

const HTTP_CODE = /^[1-5]\d\d$/u;
const CODE_RANGE = /^[1-5]xx$/iu;

/**
 * The responses by status: the headers its answers carry and their bodies by media type, the
 * answer the status names alone as its example and the named ones as a map. `givenNames` are
 * those the app gives an answer on its own.
 */
export function responsesOf(
    responses: readonly InteropResponseExample[],
    hoisted: Hoisted = asWritten,
    givenNames: readonly string[] = [],
): Record<string, unknown> | undefined {
    const byKey = new Map<string, InteropResponseExample[]>();

    for (const response of responses) {
        const key = responseKeyOf(response.status);

        byKey.set(key, [...(byKey.get(key) ?? []), response]);
    }

    if (byKey.size === 0) {
        return undefined;
    }

    return Object.fromEntries(
        [...byKey].map(([key, group]) => [
            key,
            sharedRefOf(group) ?? responseOf(key, group, { hoisted, givenNames }),
        ]),
    );
}

/**
 * One answer written by itself, as a response of the components is: under no status. `called` is
 * the name of the component.
 */
export function responseAlone(
    answer: InteropResponseExample,
    { called, hoisted, givenNames = [] }: Alone,
): Record<string, unknown> {
    const key = responseKeyOf(answer.status);

    return responseOf(key, [answer], { called, hoisted, givenNames });
}

type Alone = {
    called: string;
    hoisted: Hoisted;
    givenNames?: readonly string[] | undefined;
};

/** What writing a response takes beside its answers. */
type Writing = { called?: string; hoisted: Hoisted; givenNames: readonly string[] };

/** A status a shared response answers alone calls it: among others, each answer is written. */
function sharedRefOf(group: readonly InteropResponseExample[]): { $ref: string } | undefined {
    const [only, ...others] = group;

    return only?.shared === undefined || others.length > 0
        ? undefined
        : { $ref: `${RESPONSE_COMPONENTS}${only.shared}` };
}

function responseOf(
    key: string,
    group: readonly InteropResponseExample[],
    writing: Writing,
): Record<string, unknown> {
    const { hoisted } = writing;
    const labelled = labelledOf(key, group);
    const headers = headersOfResponse(labelled, hoisted);
    const content = contentOf({ key, hoisted, told: toldBy(group) }, labelled);

    return {
        description: descriptionOf(key, group, writing),
        ...(headers !== undefined && { headers }),
        ...(content !== undefined && { content }),
    };
}

/**
 * What a response says of itself, which the format asks for: the text written for its status,
 * else what its answers say when each says something, else the names somebody gave them, else the
 * phrase of the status. A component whose code has no phrase of HTTP goes by its name.
 */
function descriptionOf(
    key: string,
    group: readonly InteropResponseExample[],
    { called, givenNames }: Writing,
): string {
    const written = firstText(...group.map((response) => response.responseDescription));
    const said = written ?? answersSaid(group) ?? answersNamed(key, group, givenNames);
    const unphrased = HTTP_STATUS_PHRASES[key] === undefined ? called : undefined;

    return said ?? unphrased ?? phraseOfStatus(key);
}

/**
 * What the answers of a status say of themselves, each text once, a paragraph each; nothing
 * unless every one says something. They are taken by media type, the order a document keeps them.
 */
export function answersSaid(group: readonly InteropResponseExample[]): string | undefined {
    const byType = [...Map.groupBy(group, ({ contentType }) => contentType).values()].flat();
    const said = byType.flatMap(({ description }) => firstText(description) ?? []);

    return said.length > 0 && said.length === group.length
        ? [...new Set(said)].join('\n\n')
        : undefined;
}

/**
 * A name nobody wrote: none, the status, or one the app gives on its own — to an answer it keeps,
 * the status with its phrase; to a new example, one of `givenNames` — numbered when another
 * already has it.
 */
function isGivenName(
    name: string,
    { key, status }: { key: string; status: string },
    givenNames: readonly string[],
): boolean {
    const bare = name.replace(/ \(\d+\)$/u, '');
    const given = ['', key, status, UNSAID_KEY, `${status} ${phraseOfStatus(key)}`];

    return given.includes(bare) || givenNames.includes(bare);
}

/** The names of the answers of a status, each once; none unless somebody named every one. */
export function answersNamed(
    key: string,
    group: readonly InteropResponseExample[],
    givenNames: readonly string[] = [],
): string | undefined {
    const names = group.flatMap(({ name, status }) =>
        isGivenName(name, { key, status }, givenNames) ? [] : [name],
    );

    return names.length === group.length ? [...new Set(names)].join('; ') : undefined;
}

/** What each answer of a status tells beside its body: nothing the response already says. */
function toldBy(
    group: readonly InteropResponseExample[],
): (response: InteropResponseExample) => string | undefined {
    const written = firstText(...group.map((response) => response.responseDescription));

    return (response) =>
        group.length > 1 || written !== undefined ? firstText(response.description) : undefined;
}

/** A code, a range of codes, or `default` for anything else, no status included. */
function responseKeyOf(status: string): string {
    if (HTTP_CODE.test(status)) {
        return status;
    }

    return CODE_RANGE.test(status) ? status.toUpperCase() : UNSAID_KEY;
}
