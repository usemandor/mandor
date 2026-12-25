import type { InteropFormat } from '@mandor/interop-core';
import type { ImportKeeps } from '@mandor/store-fs';

import type { Logger } from '../log/create-logger.js';
import { createDocumentReaders } from './document-readers.js';
import { createImportTray, type ImportTray } from './import-tray.js';

export type ImportsConfig = ImportKeeps & {
    formats: readonly InteropFormat[];
    /** The bundle a document is read in: a worker it cannot stop main from. */
    importWorker: string;
    logger: Logger;
};

/** What lasts the whole run of importing: a window that closes and comes back finds it there. */
export type Imports = { tray: ImportTray; close: () => void };

export function openImports({
    formats,
    stores,
    folderSettings,
    importWorker,
    logger,
}: ImportsConfig): Imports {
    const readers = createDocumentReaders(importWorker, {
        onFault: (fault) => {
            logger.log('error', `a document could not be read: ${fault}`);
        },
    });
    const tray = createImportTray({ formats, stores, folderSettings, readers, logger });

    return {
        tray,
        close: () => {
            tray.forgetIdle();
            void readers.close();
        },
    };
}
