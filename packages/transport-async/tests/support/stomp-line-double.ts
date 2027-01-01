import type { OutgoingStompFrame } from '../../src/stomp/encode-stomp-frame.js';
import { headerOf } from '../../src/stomp/stomp-frame.js';
import type { OpenLine } from '../../src/stomp/stomp-outbound.js';

/** An open line that keeps what is written on it, with no server behind it. */
export function stompLineDouble() {
    const written: OutgoingStompFrame[] = [];
    const channel: OpenLine = {
        agreed: '1.2',
        writable: () => true,
        write: (frame) => {
            written.push(frame);
        },
    };
    let gone = false;

    return {
        open: () => (gone ? undefined : channel),
        /** The line goes: nothing can be written from here on. */
        cut: () => {
            gone = true;
        },
        commands: () => written.map((frame) => frame.command),
        headerAt: (index: number, name: string) => {
            const frame = written[index];

            return frame === undefined ? undefined : headerOf(frame, name);
        },
    };
}
