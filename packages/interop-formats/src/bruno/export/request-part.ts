import {
    describedRowsOf,
    listedRows,
    writtenAddressOf,
    type FormatDocument,
} from '@mandor/interop-core';
import type { HttpSend } from '@mandor/schema';

import { urlWithQuery } from './url-with-query.js';

/** Bruno lists every pair of the url among its params, in the order the url has them. */
function paramsOf(request: HttpSend): FormatDocument[] {
    const written = writtenAddressOf(request.url).pairs.map(({ key, value }) => ({
        name: key,
        value,
        type: 'query',
    }));
    const path = describedRowsOf(request.pathParams).map((row) => ({ ...row, type: 'path' }));
    const query = describedRowsOf(request.query).map((row) => ({ ...row, type: 'query' }));

    return [...written, ...query, ...path];
}

/** What a request and an example's request write alike: where it goes and with which rows. */
export function requestPartOf(request: HttpSend): FormatDocument {
    return {
        method: request.method,
        url: urlWithQuery({
            url: request.url,
            query: request.query,
            encodeUrl: request.settings.encodeUrl,
        }),
        ...listedRows('headers', describedRowsOf(request.headers)),
        ...listedRows('params', paramsOf(request)),
    };
}

/** A gRPC request keeps its address as typed, its headers as metadata and its call beside them. */
export function grpcPartOf(request: HttpSend, call: FormatDocument | undefined): FormatDocument {
    return {
        url: request.url,
        ...call,
        ...listedRows('metadata', describedRowsOf(request.headers)),
    };
}
