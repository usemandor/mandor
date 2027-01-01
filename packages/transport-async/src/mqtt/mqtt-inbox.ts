import type { WsMessage } from '../client/ws-message.js';

/**
 * A broker may send what it kept right behind its CONNACK, before the connection is said to be
 * open. Those wait here, so nothing reaches the timeline ahead of the connection.
 */
export class MqttInbox {
    private held: WsMessage[] | undefined = [];

    constructor(private readonly deliver: (message: WsMessage) => void) {}

    take(message: WsMessage): void {
        if (this.held === undefined) {
            this.deliver(message);
        } else {
            this.held.push(message);
        }
    }

    /** Delivers what waited; from here on each message goes straight through. */
    open(): void {
        const held = this.held ?? [];

        this.held = undefined;

        for (const message of held) {
            this.deliver(message);
        }
    }
}
