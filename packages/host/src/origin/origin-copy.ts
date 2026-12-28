import { stat } from 'node:fs/promises';

import type { StoredOrigin } from '@mandor/store-fs';

/** Whether this machine holds the work of an origin. */
export function hasOriginCopy(origin: StoredOrigin): Promise<boolean> {
    return stat(origin.root).then(
        () => true,
        () => false,
    );
}
