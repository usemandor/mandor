import type { RequestLine } from '@mandor/schema';

import { requestsStore } from '../requests-store.js';
import { splitUrlOf } from './url-query.js';

/**
 * What the url bar says of a request: the path and its pairs. What the line leaves out, and the
 * pair being written, are kept with the request and handed to the next line, so a row written back
 * is the row it was, with what it carried.
 */
export function splitBarUrl(
    resource: string,
    text: string,
    query: readonly RequestLine[],
): { query: RequestLine[]; url: string } {
    const requests = requestsStore.getState();
    const split = splitUrlOf(text, query, requests.barMemories[resource]);

    requests.setBarMemory(resource, split.memory);

    return { query: split.query, url: split.url };
}
