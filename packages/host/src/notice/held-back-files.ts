import { strayName } from '@mandor/store-fs';

import type { Logger } from '../log/create-logger.js';
import { activeOrigin } from '../origin/active-origin.js';
import { onHeldBack } from '../repo/commit-events.js';
import { type FileNoticeCodes, raiseFiles, toldFiles } from './file-notice.js';
import type { NoticeOutbox } from './raise-notice.js';

const CODES: FileNoticeCodes = {
    named: 'files-held-back',
    unnamed: 'files-held-back-unnamed',
};

/**
 * Says which files of the open origin stay out of its history for the value of a secret they
 * hold, as the unreadable ones are said: each once, until it may go again. The log gets the path;
 * the window, the names the files carry. Answers how to stop.
 */
export function tellHeldBack(outbox: NoticeOutbox, logger: Logger): () => void {
    async function tell(known: Map<string, string>, key: string, root: string, path: string) {
        const name = await strayName(root, path);

        // Let go while its name was read.
        if (!known.has(path)) {
            return;
        }

        known.set(path, name);
        logger.log('warn', `${path} stays out of the history: it holds the value of a secret`);
        raiseFiles(outbox, CODES, key, known);
    }

    return onHeldBack((root, path, held) => {
        const origin = activeOrigin();

        if (origin?.root !== root) {
            return;
        }

        const key = `files-held-back:${origin.id}`;
        const known = toldFiles(outbox, key);

        if (!held) {
            known.delete(path);

            return;
        }

        if (!known.has(path)) {
            known.set(path, '');
            void tell(known, key, root, path);
        }
    });
}
