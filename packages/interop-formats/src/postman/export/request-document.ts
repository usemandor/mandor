import {
    concreteAuthOf,
    plainWordOf,
    writtenAddressOf,
    type FormatDocument,
    type WorkspaceFolderNode,
} from '@mandor/interop-core';
import {
    type CollectionItem,
    exampleRequest,
    type HttpSend,
    isSentQueryRow,
    queryValueOf,
    type RequestLine,
    inheritedHeaders,
    answeredExamples,
    parseHttpSend,
    type RequestExample,
    type ResponseCookie,
    type SendableBody,
    sentPairTemplateOf,
} from '@mandor/schema';

import { authDocumentOf } from './auth-document.js';
import { bodyDocumentOf, rowMarksOf, rowsOf } from './body-document.js';
import { profileDocumentOf } from './profile-document.js';
import { scriptEventsOf } from './script-events.js';

/** The query as Postman writes it: a name with no `=` has a null value, a value may be alone. */
function queryDocumentOf(lines: readonly RequestLine[]): FormatDocument[] {
    return lines
        .filter((line) => line.key !== '' || line.value !== '')
        .map((line) => ({
            key: line.key,
            value: queryValueOf(line, line.value),
            ...rowMarksOf(line),
        }));
}

/** The pairs the url writes go first among the rows: Postman reads the query from the rows. */
function urlDocumentOf(request: HttpSend): FormatDocument {
    const { base, pairs, hash } = writtenAddressOf(request.url);
    const query = [
        ...pairs.map((each) => ({ key: each.key, value: queryValueOf(each, each.value) })),
        ...queryDocumentOf(request.query),
    ];
    const pair = sentPairTemplateOf(request.settings.encodeUrl);
    const sent = request.query
        .filter(isSentQueryRow)
        .map((line) => pair(line.key, queryValueOf(line, line.value)));
    const written = [...pairs.map(({ text }) => text), ...sent];
    const variable = request.pathParams
        .filter((line) => line.key !== '')
        .map((line) => ({ key: line.key, value: line.value, ...rowMarksOf(line) }));

    return {
        raw: `${base}${written.length === 0 ? '' : `?${written.join('&')}`}${hash}`,
        ...(query.length === 0 ? {} : { query }),
        ...(variable.length === 0 ? {} : { variable }),
    };
}

/** What goes out of a request: the same whether it is the request or the one of an example. */
function requestPartOf(request: HttpSend, chain: readonly WorkspaceFolderNode[]): FormatDocument {
    const auth = concreteAuthOf(request.auth);
    const body = bodyDocumentOf(request.body);

    return {
        method: request.method,
        header: rowsOf(inheritedHeaders(chain, request.headers).sent),
        ...(body === undefined ? {} : { body }),
        url: urlDocumentOf(request),
        ...(auth === undefined ? {} : { auth: authDocumentOf(auth) }),
        ...(request.description === undefined ? {} : { description: request.description }),
    };
}

/**
 * The headers it answers with, and a type they do not say: a plain one as the language of the
 * preview, which Postman reads it back from, and any other first among the headers.
 */
function answerOf({ contentType, headers = [] }: RequestExample<SendableBody>): FormatDocument {
    const says = headers.some(({ name }) => name.toLowerCase() === 'content-type');
    const preview = plainWordOf(contentType);
    const unsaid = contentType !== '' && !says && preview === undefined;

    return {
        header: [
            ...(unsaid ? [{ key: 'Content-Type', value: contentType }] : []),
            ...headers.map(({ name, value }) => ({ key: name, value })),
        ],
        ...(preview === undefined ? {} : { _postman_previewlanguage: preview }),
    };
}

/** A cookie as Postman writes it, which asks for a domain and a path even when none is known. */
function cookieDocumentOf({
    name,
    value,
    domain = '',
    path = '',
    expires,
    httpOnly,
    secure,
}: ResponseCookie): FormatDocument {
    return {
        name,
        value,
        domain,
        path,
        ...(expires === undefined ? {} : { expires }),
        httpOnly,
        secure,
    };
}

function examplesOf(request: HttpSend, chain: readonly WorkspaceFolderNode[]): FormatDocument[] {
    return answeredExamples(request.examples).map((example) => {
        const code = Number.parseInt(example.status, 10);
        const cookies = example.cookies ?? [];

        return {
            name: example.name,
            originalRequest: requestPartOf(exampleRequest(request, example), chain),
            ...(Number.isNaN(code) ? {} : { code }),
            ...answerOf(example),
            ...(cookies.length === 0 ? {} : { cookie: cookies.map(cookieDocumentOf) }),
            body: example.body,
        };
    });
}

/**
 * One request of the collection as the item Postman lists it. Postman has no headers at a level,
 * so the request carries those of `chain`, the levels over it with the closest first: what goes
 * out is what Mandor sends.
 */
export function requestDocumentOf(
    item: CollectionItem,
    chain: readonly WorkspaceFolderNode[] = [],
): FormatDocument {
    const request = parseHttpSend(item);
    const events = scriptEventsOf(request.scripts);

    return {
        name: item.name,
        request: requestPartOf(request, chain),
        response: examplesOf(request, chain),
        ...(events.length === 0 ? {} : { event: events }),
        ...profileDocumentOf(request.settings),
    };
}
