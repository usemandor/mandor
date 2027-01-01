/**
 * Why a channel stopped taking calls: the server said goodbye, the connection went, or a ping got
 * no answer.
 */
export type ChannelDownReason = 'goaway' | 'lost' | 'keepalive';

/** A channel never comes back from `down` or `closed`: whoever wants it again opens another. */
export type ChannelState =
    | { kind: 'open' }
    | { kind: 'down'; reason: ChannelDownReason; message: string }
    | { kind: 'closed' };

export type ChannelStateHandler = (state: ChannelState) => void;

/** A handler that throws must not leave the channel half way, nor an event without a catcher. */
export function tellState(handler: ChannelStateHandler, state: ChannelState): void {
    try {
        handler(state);
    } catch (error) {
        console.error(error);
    }
}
