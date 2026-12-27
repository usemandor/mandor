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
 * else what its only answer says or is named, else the phrase of the status.
 */
function descriptionOf(key: string, group: readonly InteropResponseExample[]): string {
    const written = firstText(...group.map((response) => response.responseDescription));
    const [first, ...others] = group;

    if (written !== undefined || first === undefined || others.length > 0) {
        return written ?? phraseOfStatus(key);
    }

    const unnamed = [undefined, '', key, first.status, UNSAID_KEY];

    return (
        firstText(first.description) ??
        (unnamed.includes(first.name) ? phraseOfStatus(key) : first.name)
    );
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
