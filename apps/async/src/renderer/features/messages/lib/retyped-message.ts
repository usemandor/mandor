import type { MessageKind } from '../../../composer/composed-kind.js';
import type { HeldMessage } from './held-message.js';
import { MESSAGE_KINDS } from './message-kinds.js';

/**
 * The message once it is of another type: its address moves to the field that type keeps it in.
 * Whether it waits for an answer stays held, so that going back finds it.
 */
export function retypedMessage(message: HeldMessage, kind: MessageKind): HeldMessage {
    const from = MESSAGE_KINDS[message.kind];

    return {
        ...message,
        ...from.changed(''),
        ...MESSAGE_KINDS[kind].changed(from.said(message)),
        kind,
    };
}
