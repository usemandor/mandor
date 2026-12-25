import { commitMessage, commitPaths, type RepoChange } from '@mandor/git';
import type { Language } from '@mandor/i18n';
import type { InteropFormat } from '@mandor/interop-core';
import type { WorkspaceKind } from '@mandor/schema';
import type { ImportKeeps } from '@mandor/store-fs';

import type { Logger } from '../log/create-logger.js';
import { announceImport } from '../origin/origin-runtime.js';
import { announceCommitFailed, announceCommitted } from '../repo/commit-events.js';
import { createDocumentReaders, type DocumentReaders } from './document-readers.js';
import { createImportChanges } from './import-changes.js';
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

/** A commit git refuses leaves the document in, and is told as any other refused commit. */
async function commitImport(
    root: string,
    { paths, change }: { paths: string[]; change: RepoChange },
): Promise<void> {
    try {
        if (await commitPaths(root, paths, commitMessage(change))) {
            announceCommitted(root);
        }
    } catch (error) {
        announceCommitFailed(root, error);
    }
}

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
    const tray = createImportTray({ formats, stores, folderSettings, readers, logger });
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
        owe: commitImport,
        changed: createImportChanges(announceImport),
    };
    const queue = createImportQueue({
        tray,
        language,
        logger,
        land: (entry, job) => landDocument(entry, job, deps),
    });

    return {
        tray,
        queue,
        close: () => {
            queue.close();
            tray.forgetIdle();
            void readers.close();
        },
    };
}
