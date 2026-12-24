import type { MessageFields } from './message-fields.js';

/** One reusable message of the collection, for a Socket.IO connection. */
export type SocketIoMessageItem = MessageFields & {
    /**
     * The event it is emitted as, only when it is not the name of the message. It takes a
     * template, as the name does.
     */
    event?: string | undefined;
    /**
     * Whether an emission of this message waits for the server to acknowledge it, and for how
     * long before the wait is given up as unanswered. Absent is the same as not waiting.
     */
    expectAck?: { enabled: boolean; timeoutMs: number } | undefined;
};
