import {
    exactJsonText,
    freeName,
    type InteropHttpOperation,
    type InteropOperation,
    type InteropResponseExample,
    isRecord,
} from '@mandor/interop-core';

import { HTTP_METHODS } from '../http-methods.js';
import { isGivenName, responseKeyOf } from './document-responses.js';
import { phraseOfStatus } from './status-phrases.js';

const COMPONENT = '#/components/responses/';

/** The codes that are no number, as words. */
const WORDS_OF_KEY: Readonly<Record<string, string>> = { default: 'Default' };

/** The name of a status as a component takes it, when nobody gave its response one. */
function nameOfStatus(key: string): string {
    const words = (WORDS_OF_KEY[key] ?? phraseOfStatus(key)).split(/[^A-Za-z0-9]+/u);

    return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join('');
}

/** The component the response of a status goes by: the name a level gives it, else its status. */
function componentNameOf(level: string, status: string, givenNames: readonly string[]): string {
    const key = responseKeyOf(status);
    const given = isGivenName(level, { key, status }, givenNames);

    return given ? nameOfStatus(key) : level.replace(/ \(\d+\)$/u, '');
}

/**
 * The answers of an operation as its document writes them: one a level names after its component
 * goes under its status again, since the component says the name once.
 */
export function answersOfOperation(
    { responses, commonResponses = {} }: InteropHttpOperation,
    givenNames: readonly string[] = [],
): readonly InteropResponseExample[] {
    return responses.map((answer) => {
        const level = commonResponses[answer.status];

        if (
            level === undefined ||
            answer.name !== componentNameOf(level, answer.status, givenNames)
        ) {
            return answer;
        }

        return { ...answer, name: answer.status };
    });
}

/** The operations the document writes: the first of each method of each path. */
function written(operations: readonly InteropOperation[]): InteropHttpOperation[] {
    const taken = new Map<string, InteropHttpOperation>();

    for (const { http } of operations) {
        const method = http?.method.toLowerCase() ?? '';
        const route = JSON.stringify([http?.path, method]);

        if (http !== undefined && HTTP_METHODS.includes(method) && !taken.has(route)) {
            taken.set(route, http);
        }
    }

    return [...taken.values()];
}

/** The responses the document has under one operation, none when it has none. */
function responsesAt(
    paths: Record<string, Record<string, unknown>>,
    { path, method }: InteropHttpOperation,
): Record<string, unknown> {
    const operation = paths[path]?.[method.toLowerCase()];
    const responses = isRecord(operation) ? operation['responses'] : undefined;

    return isRecord(responses) ? responses : {};
}

/**
 * Writes each response an operation takes from a level once, among the components, and points the
 * operation at it. Two of one name that say something else keep a name each.
 */
export function sharedResponses(
    operations: readonly InteropOperation[],
    paths: Record<string, Record<string, unknown>>,
    givenNames: readonly string[] = [],
): Record<string, unknown> {
    const components: Record<string, unknown> = {};
    const taken = new Map<string, string>();

    for (const http of written(operations)) {
        const responses = responsesAt(paths, http);

        for (const [status, level] of Object.entries(http.commonResponses ?? {})) {
            const key = responseKeyOf(status);
            const said = exactJsonText(responses[key]);
            const name = freeName(componentNameOf(level, status, givenNames), said, taken);

            taken.set(name, said);
            components[name] = responses[key];
            responses[key] = { $ref: COMPONENT + name };
        }
    }

    return components;
}
