import { failure, success, type Result } from '@mandor/ipc';
import { urlWithQuery, withDefaultScheme, type QueryPairs } from '@mandor/vars';

import { fillPathParams } from './path-params.js';

/** The url as written, with what goes into its path and its query. */
export type SentUrlParts = {
    url: string;
    path: readonly [string, string][];
    query: QueryPairs;
    /** What it is sent over when the url names no scheme. */
    scheme?: 'grpc' | 'http' | undefined;
};

/**
 * The url a request is sent to: its path filled, its query appended, over http where no scheme
 * was typed, as a browser bar takes it, and a gRPC call over grpc. Refuses only what cannot go out at all.
 */
export function sentUrlOf({ url, path, query, scheme = 'http' }: SentUrlParts): Result<string> {
    if (url.trim() === '') {
        return failure('request-no-url', 'the request has no url');
    }

    const filled = fillPathParams(url, path, { encode: query.encode });

    try {
        return success(urlWithQuery(withDefaultScheme(filled, scheme), query));
    } catch {
        return failure('request-url', 'the url is not an absolute url');
    }
}
