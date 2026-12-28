import type { StoredOrigin } from '@mandor/store-fs';

import type { Logger } from '../log/create-logger.js';
import { setActiveOrigin } from './active-origin.js';
import { originAccess } from './origin-access.js';
import { openOriginRuntime } from './origin-runtime.js';

/** Makes this origin the one the app works in: its files are watched and its remote followed. */
export function followOrigin(userDataDir: string, logger: Logger, origin: StoredOrigin): void {
    setActiveOrigin(origin);
    openOriginRuntime({ ...origin, userDataDir }, logger, {
        name: origin.name,
        kind: origin.kind,
        access: () => originAccess(userDataDir, origin),
    });
}
