import type { InteropResponseExample } from '@mandor/interop-core';

import { firstText } from '../document/node-access.js';
import { contentOf, labelledOf, UNSAID_KEY } from './response-content.js';
import { headersOfResponse } from './response-headers.js';
import { asWritten, type Hoisted } from './schema-components.js';
import { phraseOfStatus } from './status-phrases.js';

const HTTP_CODE = /^[1-5]\d\d$/u;
const CODE_RANGE = /^[1-5]xx$/iu;

/**
 * The responses by status: the headers its answers carry and their bodies by media type, the
 * answer the status names alone as its example and the named ones as a map.
 */
export function responsesOf(
    responses: readonly InteropResponseExample[],
    hoisted: Hoisted = asWritten,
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
        [...byKey].map(([key, group]) => [key, responseOf(key, group, hoisted)]),
    );
}

function responseOf(
    key: string,
    group: readonly InteropResponseExample[],
    hoisted: Hoisted,
): Record<string, unknown> {
    const labelled = labelledOf(key, group);
    const headers = headersOfResponse(labelled);
    const content = contentOf({ key, hoisted, told: toldBy(group) }, labelled);

    return {
        description: descriptionOf(key, group),
        ...(headers !== undefined && { headers }),
        ...(content !== undefined && { content }),
    };
}

/**
 * What a response says of itself, which the format asks for: the text written for its status,
 * else what its only answer says, else the names somebody gave its answers, else the phrase of
 * the status.
 */
function descriptionOf(key: string, group: readonly InteropResponseExample[]): string {
    const written = firstText(...group.map((response) => response.responseDescription));
    const [first, ...others] = group;
    const alone = others.length === 0 ? firstText(first?.description) : undefined;

    return written ?? alone ?? answersNamed(key, group) ?? phraseOfStatus(key);
}

/**
 * A name nobody wrote: none, the status, or the one the app gives an answer it keeps, the status
 * with its phrase, numbered when another already has it.
 */
function isGivenName(name: string, key: string, status: string): boolean {
    const bare = name.replace(/ \(\d+\)$/u, '');
    const given = ['', key, status, UNSAID_KEY, `${status} ${phraseOfStatus(key)}`];

    return given.includes(bare);
}

/** The names of the answers of a status, each once; none unless somebody named every one. */
export function answersNamed(
    key: string,
    group: readonly InteropResponseExample[],
): string | undefined {
    const names = group.flatMap(({ name, status }) =>
        isGivenName(name, key, status) ? [] : [name],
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
