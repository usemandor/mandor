import type { InteropStompSend } from '@mandor/interop-core';

import { STOMP_BESIDE } from '../document/stomp-beside.js';

type Written = Record<string, unknown>;

function beside(entries: Written): Written {
    const said = Object.entries(entries).filter(([, value]) => value !== undefined);

    return said.length === 0 ? {} : { [STOMP_BESIDE]: Object.fromEntries(said) };
}

/** What an operation says of how its STOMP message is sent. */
export function stompOperationOf(stomp: InteropStompSend | undefined): Written {
    const { receipt, isDestinationless } = stomp ?? {};

    return beside({ receipt, noDestination: isDestinationless === true ? true : undefined });
}

/** The message with the headers its STOMP frame carries. */
export function withStompMessage(message: Written, stomp: InteropStompSend | undefined): Written {
    return { ...message, ...beside({ headers: stomp?.headers }) };
}
