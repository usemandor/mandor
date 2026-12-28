import {
    createRequestItem,
    type CurlRequest,
    REQUEST_ITEM_KIND,
    type SendableOf,
} from '@mandor/schema';
import { withRowsOfPath } from '@mandor/vars';

/** The name a request that is in no collection goes by. */
const LOOSE_NAME = 'send';

/** The request a curl command describes, as one that can be sent: it is in no collection. */
export function curlItem(request: CurlRequest): SendableOf<'request'> {
    const blank = createRequestItem({ name: LOOSE_NAME });
    const { method, url, query, headers, body, settings, auth } = request;

    return {
        ...blank,
        kind: REQUEST_ITEM_KIND,
        method,
        url,
        query,
        headers,
        body,
        pathParams: withRowsOfPath(url, []),
        settings: { ...blank.settings, ...settings },
        ...(auth === undefined ? {} : { auth }),
    };
}
