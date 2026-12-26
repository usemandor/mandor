import type { Language } from '@mandor/i18n';
import type { InteropFormat } from '@mandor/interop-core';
import type { WorkspaceKind } from '@mandor/schema';
import type { ImportKeeps } from '@mandor/store-fs';

import type { Logger } from '../log/create-logger.js';
import { announceImport } from '../origin/origin-runtime.js';
import { createDocumentReaders, type DocumentReaders } from './document-readers.js';
import { createHeavyTurns } from './heavy-document.js';
import { createImportChanges } from './import-changes.js';
import { createImportHistory } from './import-history.js';
import { createImportQueue, type ImportQueue } from './import-queue.js';
import { createImportTray, type ImportTray } from './import-tray.js';
import { landDocument, type LandDeps } from './land-document.js';

export type ImportsConfig = ImportKeeps & {
    formats: readonly InteropFormat[];
    /** The bundle a document is read in: a worker it cannot stop main from. */
    importWorker: string;
    /** The kind of workspace this app hosts: the one an import makes. */
    kind: WorkspaceKind;
    /** Where the store of the system keeps the values of the secrets a document brings. */
    userDataDir: string;
    /** The language of the window, which names the copies. */
    language: () => Language;
    logger: Logger;
    /** How documents are read: by workers of `importWorker`, unless a test reads them itself. */
    readers?: DocumentReaders | undefined;
};

/** What lasts the whole run of importing: a window that closes and comes back finds it there. */
export type Imports = { tray: ImportTray; queue: ImportQueue; close: () => void };

export function openImports({
    formats,
    stores,
    folderSettings,
    importWorker,
    kind,
    userDataDir,
    language,
    logger,
    readers = createDocumentReaders(importWorker, {
        onFault: (fault) => {
            logger.log('error', `a document could not be read: ${fault}`);
        },
    }),
}: ImportsConfig): Imports {
    const heavy = createHeavyTurns();
    const tray = createImportTray({ formats, stores, folderSettings, readers, heavy, logger });
    const history = createImportHistory(logger);
    const deps: LandDeps = {
        stores,
        folderSettings,
        userDataDir,
        kind,
        logger,
        read: (entry) => tray.read(entry),
        progress: (id, written) => {
            tray.update(id, { written });
        },
        owe: history.owe,
        changed: createImportChanges(announceImport),
    };
    const queue = createImportQueue({
        tray,
        heavy,
        language,
        logger,
        land: (entry, job, ahead) => landDocument(entry, job, deps, ahead),
        onWriting: history.writing,
    });

    return {
        tray,
        queue,
        close: () => {
            queue.close();
            history.close();
            tray.forgetIdle();
            void readers.close();
        },
    };
}
