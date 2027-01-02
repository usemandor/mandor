import { createHash } from 'node:crypto';

import type { BodySpill, SyncBody } from '@mandor/transport-sync';

/**
 * The body of an answer as it is written: in memory up to the threshold, on disk past it, the
 * same two ways a response of HTTP is held.
 */
export class GrpcBody {
    private readonly thresholdBytes: number;
    private readonly open: () => Promise<BodySpill>;
    private readonly hash = createHash('sha256');
    private held: Buffer[] = [];
    private spill: BodySpill | undefined;
    private written = 0;

    constructor(thresholdBytes: number, open: () => Promise<BodySpill>) {
        this.thresholdBytes = thresholdBytes;
        this.open = open;
    }

    get bytes(): number {
        return this.written;
    }

    async add(text: string): Promise<void> {
        const chunk = Buffer.from(text, 'utf8');

        this.written += chunk.length;
        this.hash.update(chunk);

        if (this.spill !== undefined) {
            await this.spill.write(chunk);

            return;
        }

        this.held.push(chunk);

        if (this.written > this.thresholdBytes) {
            this.spill = await this.open();
            await this.spill.write(Buffer.concat(this.held));
            this.held = [];
        }
    }

    async finish(): Promise<SyncBody> {
        if (this.spill === undefined) {
            return { kind: 'inline', bytes: Buffer.concat(this.held) };
        }

        const sha256 = this.hash.digest('hex');
        const ref = await this.spill.finish(sha256);

        this.spill = undefined;

        return { kind: 'spilled', ref, bytes: this.written, sha256 };
    }

    /** Lets go of what was written of a body nobody will keep. */
    async abort(): Promise<void> {
        await this.spill?.abort();
    }
}
