import type { HeldMessage } from './lib/held-message.js';

export type MessagesSlice = {
    /** What the disk said, filed under the resource so two views of one item share one answer. */
    messages: Record<string, HeldMessage>;
    /** Resources with a read in flight. A second view asks nothing and waits for the first. */
    reading: string[];
};

export function initialMessagesSlice(): MessagesSlice {
    return { messages: {}, reading: [] };
}
