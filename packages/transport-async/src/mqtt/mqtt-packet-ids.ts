import type { MqttClient as Library } from 'mqtt';

const HIGHEST = 65_535;

/**
 * The packet ids of a session. The library starts each line on a number of its own, which could
 * be one a broker that kept the session still holds from a QoS 2 publish it never finished: it
 * would answer the new message for the old one. These go on from line to line and skip those.
 */
export class MqttPacketIds implements Provider {
    private readonly held = new Set<number>();
    private last = Math.floor(Math.random() * HIGHEST);

    allocate(): number {
        do {
            this.last = (this.last % HIGHEST) + 1;
        } while (this.held.has(this.last) && this.held.size < HIGHEST);

        return this.last;
    }

    getLastAllocated(): number {
        return this.last;
    }

    /** A QoS 2 publish left under this id: the broker holds it until it is answered. */
    hold(id: number): void {
        this.held.add(id);
    }

    release(id: number): void {
        this.held.delete(id);
    }

    /** The broker kept no session: it holds nothing. */
    forget(): void {
        this.held.clear();
    }

    register(): boolean {
        return true;
    }

    deallocate(): void {
        // An id is free once its exchange ends, and only QoS 2 outlives a line: see `release`.
    }

    clear(): void {
        // The library clears at every CONNACK; what a session holds outlives that.
    }
}

type Provider = Library['messageIdProvider'];
