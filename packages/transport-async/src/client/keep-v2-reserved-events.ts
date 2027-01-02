import { isReservedEvent } from './socketio-reserved-events.js';

/**
 * An event packet, the only kind the v2 client hands `onevent`. Its parser lets through no name
 * but a string or a number, and one with no data is refused at the engine.
 */
type V2Door = { onevent: (packet: { data: [string | number, ...unknown[]] }) => void };

/**
 * Hears every named event of a v2 socket at the one door they all come through: it has no
 * `onAny`. A server can write any name, the ones the client raises on itself among them, and a
 * `disconnect` of the server's would read as the end of the socket, so such an event is only
 * heard. The parser of v4 refuses those names by itself.
 */
export function keepV2ReservedEvents(
    socket: object,
    listeners: readonly ((event: string | number, ...args: unknown[]) => void)[],
): void {
    const door = socket as V2Door;
    const deliver = door.onevent.bind(door);

    door.onevent = (packet) => {
        const [event, ...args] = packet.data;

        for (const listener of listeners) {
            listener(event, ...args);
        }

        if (!isReservedEvent('v2', event)) {
            deliver(packet);
        }
    };
}
