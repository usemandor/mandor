import type { HttpResponse, RequestExample, ResponseHeader } from '@mandor/schema';

import { answerRedactor } from '../secret/redact-message.js';
import type { ContractDifference } from './contract-differences.js';

/** The lines the transport or whatever stands on the way writes: nobody's promise to keep. */
const TRANSPORT_HEADERS = new Set([
    'alt-svc',
    'connection',
    'content-encoding',
    'content-length',
    'content-type',
    'date',
    'keep-alive',
    'proxy-connection',
    'server',
    'te',
    'trailer',
    'transfer-encoding',
    'upgrade',
    'via',
]);

const JSON_TYPE = /^[^/]+\/(?:json|[^/]+\+json)$/u;

/** A type as it is compared: without its parameters, in one case. */
function mediaType(value: string): string {
    return value.replace(/;.*$/su, '').trim().toLowerCase();
}

function headerOf(headers: readonly (readonly [string, string])[], name: string): string {
    return headers.find(([key]) => key.toLowerCase() === name)?.[1] ?? '';
}

function declaredType(headers: readonly ResponseHeader[]): string {
    return headers.find((row) => row.name.toLowerCase() === 'content-type')?.value ?? '';
}

function isJson(text: string): boolean {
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
function typeAsked(example: RequestExample) {
    const shaped = (example.schema ?? '').trim() !== '';

    if (!shaped && example.body.trim() === '') {
        return undefined;
    }

    const declared = mediaType(declaredType(example.headers ?? []) || example.contentType);

    if (declared !== '') {
        return { expected: declared, admits: (got: string) => declares(declared, got) };
    }

    return shaped || isJson(example.body)
        ? { expected: 'a JSON type', admits: (got: string) => JSON_TYPE.test(got) }
        : undefined;
}

/** How the content type of an answer with a body breaks what its example declares. */
export function typeDifference(
    example: RequestExample,
    response: HttpResponse,
): ContractDifference | undefined {
    const asked = typeAsked(example);

    if (asked === undefined || response.body === null || response.sizes.bodyBytes === 0) {
        return undefined;
    }

    const got = mediaType(headerOf(response.headers, 'content-type'));

    if (asked.admits(got)) {
        return undefined;
    }

    const shown = got === '' ? 'none' : answerRedactor()(got);

    return { field: 'Content-Type', expected: asked.expected, got: shown };
}

/** The headers the example documents that did not come; their values are not compared. */
export function missingHeaders(example: RequestExample, response: HttpResponse): string[] {
    const came = new Set(response.headers.map(([name]) => name.toLowerCase()));

    return (example.headers ?? [])
        .map(({ name }) => name)
        .filter((name) => {
            const key = name.trim().toLowerCase();

            return key !== '' && !TRANSPORT_HEADERS.has(key) && !came.has(key);
        });
}
