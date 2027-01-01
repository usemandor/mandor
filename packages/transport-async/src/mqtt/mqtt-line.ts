import { Duplex } from 'node:stream';

import type { MqttError } from './mqtt-error.js';
import { HEARD_MS } from './mqtt-goodbye.js';
import { packetGuard } from './mqtt-packet-guard.js';
import { firstPacketSize } from './password-only-connect.js';

export type MqttLineOptions = {
    /** The most bytes a published packet may announce. */
    cap: number;
    /** The socket failed, or what arrives cannot be read on. */
    onFailure: (error: Error) => void;
    /** Rewrites the first packet written, once it is whole. */
    rewriteConnect?: ((packet: Buffer) => Buffer) | undefined;
};

type Written = (error?: Error | null) => void;

/**
 * The stream the library speaks over, between it and the socket. It watches the headers of what
 * arrives, and it answers a write only when the socket has taken it: a write of no bytes answers
 * once everything before it has left.
 */
export class MqttLine extends Duplex {
    private readonly inspect: (chunk: Buffer) => MqttError | undefined;
    private rewrite: ((packet: Buffer) => Buffer) | undefined;
    private held: Buffer = Buffer.alloc(0);
    private refused = false;
    private parting: Buffer | undefined;
    private arrived = 0;

    constructor(
        private readonly transport: Duplex,
        private readonly options: MqttLineOptions,
    ) {
        super({ allowHalfOpen: false, autoDestroy: false });
        this.inspect = packetGuard(options.cap);
        this.rewrite = options.rewriteConnect;
        transport.on('data', (chunk: Buffer) => {
            this.receive(chunk);
        });
        transport.on('error', (error: Error) => {
            options.onFailure(error);
        });
        // A websocket the broker closes politely only ends: nothing else says that it went.
        transport.on('end', () => {
            this.gone();
        });
        transport.on('close', () => {
            this.gone();
        });
        this.on('end', () => this.destroy());
    }

    /** How many bytes the socket has brought, those of a packet still arriving included. */
    get received(): number {
        return this.arrived;
    }

    override _read(): void {
        this.transport.resume();
    }

    override _write(chunk: Buffer, _encoding: BufferEncoding, done: Written): void {
        const bytes = this.rewrite === undefined ? chunk : this.gather(chunk, this.rewrite);

        if (bytes.length === 0) {
            done(this.transport.destroyed ? new Error('the line is gone') : null);

            return;
        }

        this.transport.write(bytes, done);
    }

    override _final(done: Written): void {
        if (!this.transport.destroyed) {
            this.transport.end();
        }

        done();
    }

    override _destroy(error: Error | null, done: Written): void {
        if (this.parting === undefined || this.transport.destroyed) {
            this.transport.destroy();
        } else {
            this.part(this.parting);
        }

        done(error);
    }

    /**
     * Lets go of the line at once for whoever speaks over it, and leaves the socket behind just
     * long enough for the broker to hear the goodbye.
     */
    leave(goodbye: Buffer): void {
        this.refused = true;
        this.parting = goodbye;
        this.destroy();
    }

    private part(goodbye: Buffer): void {
        const { transport } = this;
        const cut = setTimeout(() => {
            transport.destroy();
        }, HEARD_MS);

        transport.once('close', () => {
            clearTimeout(cut);
        });
        transport.resume();
        transport.write(goodbye);
    }

    /** The far side went: nothing more arrives, and nothing more can be written. */
    private gone(): void {
        this.end();
        this.push(null);
    }

    private gather(chunk: Buffer, rewrite: (packet: Buffer) => Buffer): Buffer {
        this.held = Buffer.concat([this.held, chunk]);

        const size = firstPacketSize(this.held);

        if (size === undefined || this.held.length < size.total) {
            return Buffer.alloc(0);
        }

        this.rewrite = undefined;

        return rewrite(this.held);
    }

    private receive(chunk: Buffer): void {
        this.arrived += chunk.length;

        if (this.refused) {
            return;
        }

        const failure = this.inspect(chunk);

        if (failure !== undefined) {
            this.refused = true;
            this.options.onFailure(failure);

            return;
        }

        if (!this.push(chunk)) {
            this.transport.pause();
        }
    }
}
