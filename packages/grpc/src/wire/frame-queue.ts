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

    constructor(limit: number) {
        this.limit = limit;
    }

    write(chunk: Buffer): void {
        if (this.broken) {
            return;
        }

        this.chunks.push(chunk);
        this.held += chunk.length;

        let more = true;

        while (more && this.held >= this.wanted) {
            more = this.cut();
        }
    }

    shift(): GrpcFrame | undefined {
        return this.frames.shift();
    }

    /** Takes the first frame of what is held, once all of it is here. */
    private cut(): boolean {
        const buffer = Buffer.concat(this.chunks);
        const length = buffer.readUInt32BE(1);
        const end = PREFIX + length;

        // Over the limit, or not gRPC at all: nothing after it can be read either.
        this.broken = length > this.limit;
        this.wanted = end;
        this.chunks = [buffer];

        if (this.broken || buffer.length < end) {
            return false;
        }

        this.frames.push({ compressed: buffer[0] === 1, bytes: buffer.subarray(PREFIX, end) });
        this.chunks = [buffer.subarray(end)];
        this.held = buffer.length - end;
        this.wanted = PREFIX;

        return true;
    }
}
