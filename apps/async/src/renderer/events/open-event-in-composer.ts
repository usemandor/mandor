import type { MessageKind } from '../composer/composed-kind.js';
import { openInComposer } from '../composer/open-in-composer.js';

/** Opens a message of the collection on a connection that sends its kind, if one takes it. */
export function openEventInComposer(kind: MessageKind, resource: string): boolean {
    return openInComposer(kind, resource);
}
