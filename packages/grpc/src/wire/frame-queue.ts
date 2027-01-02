export type GrpcFrame = { compressed: boolean; bytes: Buffer };

const PREFIX = 5;

/** The messages of a response, cut from its bytes by the five byte prefix of gRPC. */
export class FrameQueue {
    private readonly limit: number;
    private chunks: Buffer[] = [];
    private held = 0;
    private wanted = PREFIX;
    private readonly frames: GrpcFrame[] = [];
    private broken = false;
    private total = 0;
    private wrongFlag: number | undefined;

    constructor(limit: number) {
        this.limit = limit;
    }

    write(chunk: Buffer): void {
        if (this.broken) {
            return;
        }

        this.chunks.push(chunk);
        this.held += chunk.length;

        if (this.held >= this.wanted) {
            const alone = this.chunks.length === 1;

            this.cut(alone ? chunk : Buffer.concat(this.chunks, this.held));
        }
    }

    shift(): GrpcFrame | undefined {
        return this.frames.shift();
    }

    /** Whole messages that ever arrived, taken out or not. */
    get arrived(): number {
        return this.total;
    }

    /** The first compression flag that arrived and is neither 0 nor 1. */
    get unknownFlag(): number | undefined {
        return this.wrongFlag;
    }

    /** What arrived of a message still not whole, without its prefix. */
    unfinished(): Buffer | undefined {
        return this.held === 0 ? undefined : Buffer.concat(this.chunks).subarray(PREFIX);
    }

    /** Walks from one message to the next without copying, and keeps what is left unfinished. */
    private cut(buffer: Buffer): void {
        let at = 0;
        let wanted = wantedAt(buffer, at);

        while (wanted <= PREFIX + this.limit && at + wanted <= buffer.length) {
            const bytes = buffer.subarray(at + PREFIX, at + wanted);
            const flag = buffer.readUInt8(at);

            if (flag > 1) {
                this.wrongFlag ??= flag;
            }

            this.frames.push({ compressed: flag === 1, bytes });
            this.total += 1;
            at += wanted;
            wanted = wantedAt(buffer, at);
        }

        // Over the limit, or not gRPC at all: nothing after it can be read either.
        this.broken = wanted > PREFIX + this.limit;

        const rest = this.broken ? Buffer.alloc(0) : buffer.subarray(at);

        this.chunks = rest.length === 0 ? [] : [rest];
        this.held = rest.length;
        this.wanted = wanted;
    }
}

/** The bytes the message starting at `at` takes, as far as they are known. */
function wantedAt(buffer: Buffer, at: number): number {
    return buffer.length - at < PREFIX ? PREFIX : PREFIX + buffer.readUInt32BE(at + 1);
}
