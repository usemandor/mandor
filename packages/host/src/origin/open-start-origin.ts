import type { Language } from '@mandor/i18n';

import type { Logger } from '../log/create-logger.js';
import { ensureLocalOrigin, type LocalOriginApp } from './ensure-local-origin.js';
import { followOrigin } from './follow-origin.js';
import { rememberedOrigin } from './remembered-origin.js';

/**
 * Opens the origin the window starts in, ready before the window exists: the renderer asks for
 * it as soon as it mounts, and an origin that arrives afterwards shows as an app with nothing in
 * it. It is the one the app was left in, followed directly, or `Local`.
 *
 * Answers whether there was one it could not go back to, for the window to be told.
 */
export async function openStartOrigin(
    app: LocalOriginApp,
    userDataDir: string,
    logger: Logger,
    language: Language,
): Promise<{ lost: boolean }> {
    const local = await ensureLocalOrigin(app, userDataDir, language).catch((error: unknown) => {
        // Starting with no origin still leaves an app the user can work in once one is added.
        // Refusing to start leaves them nothing at all.
        logger.log('error', `the local origin could not be opened: ${String(error)}`);

        return null;
    });
    const remembered = await rememberedOrigin(userDataDir);
    const start = remembered.origin ?? local;

    if (remembered.lost) {
        logger.log('warn', 'the origin the app was left in could not be opened again');
    }

    if (start !== null) {
        followOrigin(userDataDir, logger, start);
    }

    return { lost: remembered.lost };
}
