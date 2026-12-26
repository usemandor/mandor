import type { ErrorCode } from '@mandor/ipc';

import { openInComposer } from '../composer/open-in-composer.js';

/** Opens an operation of the collection on a GraphQL connection, if one takes it. */
export function openOperationInComposer(
    resource: string,
    notify: (code: ErrorCode) => void,
): boolean {
    return openInComposer('operation', resource, notify);
}
