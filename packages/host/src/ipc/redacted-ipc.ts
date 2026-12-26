import { CHANNELS, type Channel } from '@mandor/ipc';
import { redactMessage } from '@mandor/runner';

import type { HandlerIpc } from './handler-ipc.js';

/**
 * The channels whose answer crosses as it is. Most hand the work of the user to the window to be
 * edited, or give it back once written: redacted, the next save would put `[redacted]` over what
 * the user wrote. The reveal is here because giving a secret to the owner who asked for it by
 * name is its whole purpose, and it says so in the log when it does.
 */
const AS_ON_DISK: ReadonlySet<Channel> = new Set([
    CHANNELS.authRead,
    CHANNELS.codegenFromCurl,
    CHANNELS.collectionChain,
    CHANNELS.collectionCreate,
    CHANNELS.collectionReadItem,
    CHANNELS.collectionTree,
    CHANNELS.conflictList,
    CHANNELS.conflictRead,
    CHANNELS.connectionCreate,
    CHANNELS.connectionList,
    CHANNELS.connectionUpdate,
    CHANNELS.cookiesList,
    CHANNELS.docList,
    CHANNELS.docRead,
    CHANNELS.docRevert,
    CHANNELS.environmentCreate,
    CHANNELS.environmentList,
    CHANNELS.environmentUpdate,
    CHANNELS.globalsRead,
    CHANNELS.globalsWrite,
    CHANNELS.networkRead,
    CHANNELS.savedGraphqlSchemaImport,
    CHANNELS.savedGraphqlSchemaList,
    CHANNELS.savedGraphqlSchemaRead,
    CHANNELS.secretReveal,
    // The drafts and the loose requests of the window, restored into the fields they were typed in.
    CHANNELS.sessionLoad,
]);

/**
 * Wraps `ipcMain` so every answer leaves redacted, except on the channels named above: a new one
 * is born covered. The handlers register through this and never through the bare object:
 * redaction that each handler had to remember is redaction that one handler forgets, and the
 * answer of a channel is a border out of the process the same as a file is.
 */
export function redactedIpc(ipc: HandlerIpc): HandlerIpc {
    return {
        handle: (channel, listener) => {
            if (AS_ON_DISK.has(channel)) {
                ipc.handle(channel, listener);

                return;
            }

            ipc.handle(channel, async (event, payload) =>
                redactMessage(await listener(event, payload)),
            );
        },
        removeHandler: (channel) => {
            ipc.removeHandler(channel);
        },
    };
}
