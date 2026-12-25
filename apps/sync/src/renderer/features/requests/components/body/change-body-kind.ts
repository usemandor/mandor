import type { RequestBody, RequestBodyType } from '@mandor/schema';

import { requestsStore } from '../../requests-store.js';
import { bodyAfterKindChange, FAMILY_OF_BODY } from './body-kinds.js';

/**
 * The body a request takes when its kind changes. What was written in the family it leaves is set
 * aside in the window and comes back when the request returns to it; it never reaches the file.
 */
export function changeBodyKind(
    resource: string,
    body: RequestBody,
    type: RequestBodyType,
): RequestBody {
    const state = requestsStore.getState();
    const aside = state.bodyAsides[resource]?.[FAMILY_OF_BODY[type]];

    state.setBodyAside(resource, FAMILY_OF_BODY[body.type], body);

    return bodyAfterKindChange(body, type, aside);
}
