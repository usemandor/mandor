/** What an engine of either version says of each packet, before it acts on it. */
type PacketSource = { on(event: string, listener: (...args: never[]) => void): unknown };

/** A packet as the engine read it off the line. */
type EnginePacket = { type: string; data?: unknown };

/** A Socket.IO connect error that carries nothing: its type, and at most a namespace and an id. */
const BARE_CONNECT_ERROR = /^4(?:\/[^,]*,?)?\d*$/u;

/** The packets the library throws on, by their type in the engine: the rest it refuses itself. */
const THROWS_ON: Partial<Record<string, (data: unknown) => boolean>> = {
    open: (data) => !isHandshake(data),
    message: (data) => typeof data === 'string' && BARE_CONNECT_ERROR.test(data),
};

/**
 * A server that answers something else than the protocol makes the library throw inside its own
 * callbacks, where nobody catches: the process reports a fault, and the connection is left
 * connecting or reading open for ever. The library says each packet before it acts on it, so one
 * it would throw on is turned there into what its parser answers for bytes it cannot read, and
 * ends as any other unreadable packet does.
 */
export function refuseForeignPackets(engine: PacketSource): void {
    engine.on('packet', (packet: EnginePacket) => {
        if (THROWS_ON[packet.type]?.(packet.data) === true) {
            packet.type = 'error';
            packet.data = 'parser error';
        }
    });
}

/** Whether the engine can open on it: an object that lists the transports it may move to. */
function isHandshake(data: unknown): boolean {
    try {
        const parsed: unknown = JSON.parse(String(data));

        return (
            typeof parsed === 'object' &&
            parsed !== null &&
            Array.isArray(Reflect.get(parsed, 'upgrades'))
        );
    } catch {
        return false;
    }
}
