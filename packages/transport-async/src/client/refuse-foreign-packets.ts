/** What an engine of either version says of each packet, before it acts on it. */
type PacketSource = { on(event: string, listener: (...args: never[]) => void): unknown };

/** A packet as the engine read it off the line. */
type EnginePacket = { type: string; data?: unknown };

/** A packet as the parser of the v2 client hands it over: one it could not read names no namespace. */
type V2Read = { nsp?: string };

/** The part of a v2 client that reads what its engine hears. */
type V2Manager = {
    engine: { close: () => void };
    onclose: (reason: string) => void;
    ondata: (data: unknown) => void;
    ondecoded: (packet: V2Read) => void;
    onerror: (error: Error & { code?: unknown }) => void;
};

/**
 * A Socket.IO event or connect error that carries nothing: its type, then at most a namespace and
 * an id. The parser takes it for a packet, and either client then emits what it has no name for.
 */
const BARE_PACKET = /^(?:[24]|5\d+-)(?:\/[^,]*,?)?\d*$/u;

/** The packets the library throws on, by their type in the engine: the rest it refuses itself. */
const THROWS_ON: Partial<Record<string, (data: unknown) => boolean>> = {
    open: (data) => !isHandshake(data),
    message: (data) => typeof data === 'string' && BARE_PACKET.test(data),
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

/**
 * The v4 client ends the line on a frame it cannot read, and says why. The v2 one lets what its
 * parser throws escape, drops its answer and stays open, or closes without a reason when it is
 * the engine that cannot read. This ends a v2 line the way a v4 one ends. Set before it dials:
 * the client takes the handlers as they are when the engine opens.
 */
export function endUnreadableFrames(client: object): void {
    const manager = client as V2Manager;
    const read = manager.ondata.bind(manager);
    const heard = manager.ondecoded.bind(manager);
    const failed = manager.onerror.bind(manager);

    /** What the parser read of the frame in hand, handed on once the parser is done with it. */
    let decoded: V2Read | undefined;

    function end(): void {
        manager.onclose('parse error');
        manager.engine.close();
    }

    function handOn(packet: V2Read): void {
        if (packet.nsp === undefined) {
            end();

            return;
        }

        heard(packet);
    }

    manager.ondecoded = (packet) => {
        decoded = packet;
    };

    // Only what the parser throws says the frame cannot be read: what a listener throws while
    // taking the packet is a fault of its own, so the packet is handed on outside the `try`.
    manager.ondata = (data) => {
        try {
            read(data);
        } catch {
            end();

            return;
        }

        const packet = decoded;

        decoded = undefined;

        if (packet !== undefined) {
            handOn(packet);
        }
    };

    manager.onerror = (error) => {
        failed(error);

        if (error.code === 'parser error') {
            end();
        }
    };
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
