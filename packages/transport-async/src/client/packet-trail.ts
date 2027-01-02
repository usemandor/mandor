import { WsClientError } from './ws-client-error.js';

/** A packet as the engine of either version queues it: one object from its birth to its write. */
type Packet = object;

type Written = (error?: Error | null) => void;

/** The websocket under an engine, which says what became of each frame it is handed. */
type FrameLine = {
    send: (data: unknown, options: unknown, written?: Written) => void;
    terminate: () => void;
};

/** What carries the packets of an engine: a websocket, or the requests of polling. */
type Carrier = { readonly ws?: FrameLine | undefined; write: (packets: Packet[]) => void };

/** What an engine of either version says of its packets. */
type PacketEngine = {
    on(event: string, listener: (...args: never[]) => void): unknown;
    readonly transport: Carrier;
};

/** One emission: whether the engine took it, its packets yet to leave, and who hears of a loss. */
type Emission = { packets: Set<Packet | undefined>; taken: boolean; unsent: () => void };

/** How an engine names the end its own side asked for, which still writes what it holds. */
const ASKED_END = 'forced close';

/**
 * Follows each emission of a Socket.IO socket until its packets leave. The library queues an
 * emission and forgets it: when the line goes first, what it still held is dropped without a
 * word, and the emission would read as sent.
 *
 * Over a websocket a packet left once the socket wrote it. By polling it left with the request
 * that carries it: nobody on this side knows whether a request cut halfway arrived.
 */
export class PacketTrail {
    private readonly waiting = new Map<Packet | undefined, Emission>();
    private current: Emission | undefined;
    private engine: PacketEngine | undefined;
    private leaving: { timer: ReturnType<typeof setTimeout>; done: () => void } | undefined;

    /** Follows the packets of an engine, and of the websocket it moves to. Set as it dials. */
    watch(dialed: object): void {
        const engine = dialed as PacketEngine;

        this.engine = engine;
        engine.on('packetCreate', (packet: Packet) => {
            this.take(packet);
        });
        engine.on('upgrade', () => {
            this.carry(engine.transport);
        });
        engine.on('close', (reason: string) => {
            this.end(engine.transport, reason);
        });
        this.carry(engine.transport);
    }

    /**
     * Runs an emission, and calls `unsent` once if the line goes before all of it leaves. An
     * engine on its way out takes no packet, and that is refused.
     */
    follow(emit: () => void, unsent: () => void): void {
        const emission: Emission = { packets: new Set(), taken: false, unsent };

        this.current = emission;

        try {
            emit();
        } finally {
            this.current = undefined;
        }

        if (!emission.taken) {
            throw new WsClientError('send', 'closing');
        }
    }

    /**
     * Calls `done` once nothing followed waits to leave: at once with nothing waiting, and at
     * the latest after `withinMs`, when the line is cut and what stayed is lost.
     */
    settle(withinMs: number, done: () => void): void {
        if (this.waiting.size === 0) {
            done();

            return;
        }

        const timer = setTimeout(() => {
            this.abandon(this.engine?.transport);
        }, withinMs);

        this.leaving = { timer, done };
    }

    /** Stops waiting for what has yet to leave: whoever asked is not called. */
    stop(): void {
        clearTimeout(this.leaving?.timer);
        this.leaving = undefined;
    }

    /** A packet the engine queued; the ones of its own, as a pong, belong to no emission. */
    private take(packet: Packet): void {
        if (this.current === undefined) {
            return;
        }

        this.current.taken = true;
        this.current.packets.add(packet);
        this.waiting.set(packet, this.current);
    }

    private carry(carrier: Carrier): void {
        const write = carrier.write.bind(carrier);
        // Both engines write a batch in order and at once, one frame for each packet.
        let batch: Packet[] = [];

        carrier.write = (packets) => {
            batch = [...packets];

            if (carrier.ws === undefined) {
                batch.forEach((packet) => {
                    this.left(packet);
                });
            }

            write(packets);
            this.heardOut();
        };

        if (carrier.ws !== undefined) {
            this.hear(carrier.ws, () => batch.shift());
        }
    }

    /** Has a websocket say of each frame whether it was written, the packet it is for in hand. */
    private hear(line: FrameLine, next: () => Packet | undefined): void {
        const send = line.send.bind(line);

        line.send = (data, options) => {
            const packet = next();

            send(data, options, (error) => {
                this.written(packet, error);
            });
        };
    }

    private written(packet: Packet | undefined, error: Error | null | undefined): void {
        const emission = this.waiting.get(packet);

        if (emission === undefined) {
            return;
        }

        if (error instanceof Error) {
            this.lose(emission);

            return;
        }

        this.left(packet);
        this.heardOut();
    }

    private left(packet: Packet | undefined): void {
        this.waiting.get(packet)?.packets.delete(packet);
        this.waiting.delete(packet);
    }

    private lose(emission: Emission): void {
        for (const packet of emission.packets) {
            this.waiting.delete(packet);
        }

        emission.unsent();
        this.heardOut();
    }

    /** Calls whoever waits, once nothing is left to leave. */
    private heardOut(): void {
        const { leaving, waiting } = this;

        if (leaving === undefined || waiting.size > 0) {
            return;
        }

        this.stop();
        leaving.done();
    }

    /**
     * The engine ended. One this side asked to end is still writing, and what becomes of it is
     * heard by nobody. Any other end leaves the rest unsent.
     */
    private end(carrier: Carrier, reason: string): void {
        if (reason === ASKED_END || this.waiting.size === 0) {
            this.waiting.clear();

            return;
        }

        this.abandon(carrier);
    }

    /**
     * Gives up on what has yet to leave, and cuts its websocket for that to be true: after a
     * heartbeat ran out the library would only ask it to close.
     */
    private abandon(carrier: Carrier | undefined): void {
        const emissions = new Set(this.waiting.values());

        carrier?.ws?.terminate();

        for (const emission of emissions) {
            this.lose(emission);
        }
    }
}
