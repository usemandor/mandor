import { reloadMessage } from '../features/messages/lib/reload-message.js';
import { messagesStore } from '../features/messages/messages-store.js';
import { reloadOperation } from '../features/operations/lib/reload-operation.js';
import { operationsStore } from '../features/operations/operations-store.js';

/**
 * Brings what a tab of an item shows up to its file, after a connection wrote it. An item no tab
 * ever read is left unread: opening it reads the file.
 */
export async function reloadReadItem(resource: string): Promise<void> {
    if (messagesStore.getState().messages[resource] !== undefined) {
        await reloadMessage(resource);
    }

    if (operationsStore.getState().operations[resource] !== undefined) {
        await reloadOperation(resource);
    }
}
