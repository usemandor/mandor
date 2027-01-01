import {
    concreteAuthOf,
    describedRowsOf,
    listedRows,
    type FormatDocument,
    type WorkspaceFolderNode,
} from '@mandor/interop-core';
import {
    type CollectionItem,
    type ConcreteAuth,
    decodedEscapes,
    type HttpSend,
    inheritedHeaders,
    parseHttpSend,
} from '@mandor/schema';

import { outsideCode } from '../outside-code.js';
import { authDocumentOf } from './auth-document.js';
import { bodyDocumentOf } from './body-document.js';
import { insomniaIdOf } from './insomnia-id.js';
import { queryRowsOf } from './query-rows.js';
import { withInsomniaVariables } from './reference-of.js';
import { requestSettingsDocumentOf } from './request-settings-document.js';
import { scriptsDocumentOf } from './scripts-document.js';

/** Insomnia encodes a path value whole, so it takes the text the escapes of Mandor stand for. */
function pathParametersOf(request: HttpSend): FormatDocument[] {
    return request.pathParams
        .filter((line) => line.key !== '')
        .map((line) => ({ name: line.key, value: outsideCode(line.value, decodedEscapes) }));
}

/** Insomnia tells a gRPC request by how its id starts. */
const PREFIX_OF: Partial<Record<string, 'greq'>> = { grpc: 'greq' };

/** What a request says it sends: its method, body and rows, or the call of a gRPC one. */
function sentDocumentOf(request: HttpSend, headers: FormatDocument[]): FormatDocument {
    if (request.body.type === 'grpc') {
        const { method, message } = request.body;

        return {
            ...(method === '' ? {} : { protoMethodName: `/${method}` }),
            body: { text: message },
            ...listedRows('metadata', headers),
        };
    }

    const body = bodyDocumentOf(request.body);

    return {
        method: request.method,
        ...(body === undefined ? {} : { body }),
        ...listedRows('parameters', queryRowsOf(request.query)),
        ...listedRows('headers', headers),
        ...listedRows('pathParameters', pathParametersOf(request)),
    };
}

/**
 * One request of the collection as the item Insomnia lists. `where` is the path of names that
 * leads to it, which gives it an id that survives the next export. `inherited` is the auth the
 * request answers to when the place it hangs from cannot say it for it: the collection of
 * Insomnia has no auth. `above` is the same for the headers: the levels with no place in Insomnia
 * whose lines the request has to send by itself.
 */
export function requestDocumentOf(
    item: CollectionItem,
    where: readonly string[],
    inherited: ConcreteAuth | undefined,
    above: readonly WorkspaceFolderNode[] = [],
): FormatDocument {
    const request = parseHttpSend(item);
    const auth = concreteAuthOf(request.auth) ?? inherited;
    const headers = describedRowsOf(inheritedHeaders(above, request.headers).sent);
    const content: FormatDocument = {
        url: request.url,
        name: item.name,
        meta: {
            id: insomniaIdOf(PREFIX_OF[request.body.type] ?? 'req', ...where, item.name),
            ...(request.description === undefined ? {} : { description: request.description }),
        },
        ...sentDocumentOf(request, headers),
        ...(auth === undefined ? {} : { authentication: authDocumentOf(auth) }),
    };

    // A script is someone's code: its text leaves untouched, past the references.
    return {
        ...withInsomniaVariables(content),
        ...requestSettingsDocumentOf(request.settings),
        ...scriptsDocumentOf(request.scripts),
    };
}
