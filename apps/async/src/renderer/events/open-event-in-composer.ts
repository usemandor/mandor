import { openInComposer } from '../composer/open-in-composer.js';

/** Opens a message of the collection on a WebSocket or Socket.IO connection, if one takes it. */
export function openEventInComposer(resource: string): boolean {
    return openInComposer('message', resource);
}
