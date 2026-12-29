import { exampleResource, itemPartsOf } from '@mandor/collections';
import { originName } from '@mandor/shell';

import { openExample } from './open-example.js';
import type { PossibleResponse } from './possible-responses.js';

/** Opens a response written on the request in the tab of its example. */
export function openPossibleResponse(
    itemResource: string,
    { example, key }: PossibleResponse,
): void {
    const parts = itemPartsOf(itemResource);

    if (parts !== null) {
        openExample(exampleResource(originName(), parts.workspaceId, parts.path, key), {
            beside: false,
            preview: false,
            shared: example.$ref,
        });
    }
}
