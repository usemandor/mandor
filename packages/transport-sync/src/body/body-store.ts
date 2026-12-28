import { createHash } from 'node:crypto';

import type { SpillPort } from '../request/sync-request.js';
import type { BodySpill } from '../response/body-spill.js';
import type { SyncBody } from '../response/sync-body.js';

/**
 * Where the decoded bytes of one body are kept. Every byte feeds the hash and, while the total stays
 * under the spill threshold, stays in memory. Crossing the threshold opens the spill once, pours
 * what had piled up, and writes the rest as it comes — so the process never holds a whole big body.
 */
export class BodyStore {
    bytes = 0;
    /** The first thing that broke in the spill, which could not open or write. */
    failure: Error | undefined;
    private inline: Buffer[] = [];
    private inlineBytes = 0;
    private readonly hash = createHash('sha256');
    private spill: BodySpill | undefined;
    /** Set from the moment the threshold is crossed: the spill is opened once, however long it takes. */
    private spilling = false;
    /** Never rejects: a spill that fails is kept in `failure`, so no rejection waits unheard. */
    private drained: Promise<void> = Promise.resolve();
    /** Bytes handed to the spill and not yet written. */
    private waiting = 0;

    constructor(private readonly port: SpillPort) {}

    /**
     * True while more than the threshold of the body waits in memory for the spill: a disk slower
     * than the wire would otherwise pile the body up in memory, the very thing the spill is for.
     */
    get behind(): boolean {
        return this.inlineBytes + this.waiting > this.port.thresholdBytes;
    }

    /** Settles once what waits for the spill now is written, or failed to be. */
    caughtUp(): Promise<void> {
        return this.drained;
    }

    keep(chunk: Buffer): void {
        if (chunk.length === 0 || this.failure !== undefined) {
            return;
        }

        this.bytes += chunk.length;
        this.hash.update(chunk);

        const open = this.spill;

        if (open !== undefined) {
            this.queue(chunk.length, () => open.write(chunk));

            return;
        }

        this.inline.push(chunk);
        this.inlineBytes += chunk.length;

        if (!this.spilling && this.inlineBytes >= this.port.thresholdBytes) {
            this.spilling = true;
            this.queue(0, () => this.spillOver());
        }
    }

    /** The body as kept. Rejects when the spill failed: there is no file to name. */
    async finish(): Promise<SyncBody> {
        await this.drained;

        if (this.failure !== undefined) {
            throw this.failure;
        }

        if (this.spill === undefined) {
            return { kind: 'inline', bytes: Buffer.concat(this.inline) };
        }

        const sha256 = this.hash.digest('hex');

        return { kind: 'spilled', ref: await this.spill.finish(sha256), bytes: this.bytes, sha256 };
    }

    /** Half a file that could not be written is not left behind. */
    async discard(): Promise<void> {
        await this.drained;
        const open = this.spill;

        if (open !== undefined) {
            this.spill = undefined;
            await open.abort().catch(() => undefined);
        }
    }

    /**
     * Spill work runs in order; once something broke, what is still queued is skipped. `bytes` is
     * what the work carries: it waits from now until the work is done, tried or skipped.
     */
    private queue(bytes: number, work: () => Promise<void>): void {
        this.waiting += bytes;
        this.drained = this.drained
            .then(async () => {
                if (this.failure === undefined) {
                    await work();
                }
            })
            .catch((error: unknown) => {
                this.failure ??= error instanceof Error ? error : new Error(String(error));
            })
            .finally(() => {
                this.waiting -= bytes;
            });
    }

    /** The spill is the body's from the moment it opens: a write that fails still discards it. */
    private async spillOver(): Promise<void> {
        const open = await this.port.open();
        const piled = this.inline;
        const piledBytes = this.inlineBytes;

        this.spill = open;
        this.inline = [];
        this.inlineBytes = 0;
        this.waiting += piledBytes;

        try {
            for (const chunk of piled) {
                await open.write(chunk);
            }
        } finally {
            this.waiting -= piledBytes;
        }
    }
}
