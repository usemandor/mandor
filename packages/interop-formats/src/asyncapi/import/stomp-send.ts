import {
    type InteropMessage,
    type InteropOperation,
    isRecord,
    recordAt,
} from '@mandor/interop-core';
import { stompMessageItemSchema } from '@mandor/schema';

import { STOMP_BESIDE } from '../document/stomp-beside.js';

type Written = Record<string, unknown> | undefined;

const { receipt, headers } = stompMessageItemSchema.shape;

function said<Entries extends object>(entries: Entries): Partial<Entries> {
    const held = Object.entries(entries).filter(([, value]) => value !== undefined);

    return Object.fromEntries(held) as Partial<Entries>;
}

/** How the operation sends its message, as what is beside them says it. */
export function stompSendRead(
    operation: Written,
    message: Written,
): Pick<InteropOperation, 'stomp'> {
    const ofOperation = recordAt(operation ?? {}, STOMP_BESIDE);
    const ofMessage = recordAt(message ?? {}, STOMP_BESIDE);
    // What another program wrote is nobody's to answer for: a value that does not read is not said.
    const stomp = said({
        receipt: receipt.catch(undefined).parse(ofOperation['receipt']),
        headers: headers.catch(undefined).parse(ofMessage['headers']),
        isDestinationless: ofOperation['noDestination'] === true ? true : undefined,
    });

    return Object.keys(stomp).length === 0 ? {} : { stomp };
}

/** The message without what its send now holds, so no item says it twice. */
export function withoutStompRead(message: InteropMessage): InteropMessage {
    if (!isRecord(message.extras[STOMP_BESIDE])) {
        return message;
    }

    const extras = Object.fromEntries(
        Object.entries(message.extras).filter(([key]) => key !== STOMP_BESIDE),
    );

    return { ...message, extras };
}
