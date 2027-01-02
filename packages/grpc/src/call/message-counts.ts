import type { MethodKind } from '../contract/contract.js';

type MessageCounts = {
    /** The method takes one message: the sending side closes behind it. */
    takesOne: boolean;
    /** The method is answered with exactly one message. */
    answersOnce: boolean;
};

/** How many messages go each way, by the kind of the method. */
export const MESSAGE_COUNTS: Readonly<Record<MethodKind, MessageCounts>> = {
    unary: { takesOne: true, answersOnce: true },
    server: { takesOne: true, answersOnce: false },
    client: { takesOne: false, answersOnce: true },
    bidi: { takesOne: false, answersOnce: false },
};
