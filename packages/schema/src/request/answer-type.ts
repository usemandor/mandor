import { declaredTypeOf } from '../response/declared-charset.js';
import type { HttpResponse } from '../response/http-response.js';
import type { ResponseExample } from './request-example.js';

const JSON_TYPE = /^[^/]+\/(?:json|[^/]+\+json)$/u;

/** A type as it is compared: without its parameters, in one case. */
function mediaType(value: string): string {
    return value.replace(/;.*$/su, '').trim().toLowerCase();
}

function headerType(headers: readonly (readonly [string, string])[]): string {
    return headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1] ?? '';
}

/** The type an example declares, its header before its own field; empty when it says none. */
export function exampleType(example: Pick<ResponseExample, 'contentType' | 'headers'>): string {
    const rows = (example.headers ?? []).map(({ name, value }) => [name, value] as const);

    return mediaType(headerType(rows) || example.contentType);
}

/** The type an answer came with, empty when it names none; nothing when no body came. */
export function arrivedType(
    response: Pick<HttpResponse, 'body' | 'headers' | 'sizes'>,
): string | undefined {
    if (response.body === null || response.sizes.bodyBytes === 0) {
        return undefined;
    }

    return mediaType(declaredTypeOf(response));
}

/** Whether a type is one whose text is read as JSON; a wildcard may name one. */
export function isJsonType(type: string): boolean {
    return JSON_TYPE.test(type) || type.endsWith('/*');
}

function parses(text: string): boolean {
    try {
        JSON.parse(text);

        return true;
    } catch {
        return false;
    }
}

/** Whether a type that came is one the example declares, its wildcards included. */
function declares(declared: string, got: string): boolean {
    const [main = '', sub = ''] = declared.split('/');

    return declared === got || (sub === '*' && (main === '*' || got.startsWith(`${main}/`)));
}

/** What an example asks of the type of an answer; nothing when it promises no body. */
export function typeAsked(example: ResponseExample) {
    const shaped = (example.schema ?? '').trim() !== '';

    if (!shaped && example.body.trim() === '') {
        return undefined;
    }

    const declared = exampleType(example);

    if (declared !== '') {
        return { expected: declared, admits: (got: string) => declares(declared, got) };
    }

    return shaped || parses(example.body)
        ? { expected: 'a JSON type', admits: (got: string) => JSON_TYPE.test(got) }
        : undefined;
}
