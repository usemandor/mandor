import { ByteQueue } from './byte-queue.js';
import { headerReader } from './stomp-escaping.js';
import { headerOf, type StompFrame, type StompHeader } from './stomp-frame.js';
import { StompProtocolError } from './stomp-protocol-error.js';
import type { StompVersion } from './stomp-version.js';
import { utf8Of } from './utf8-text.js';

const NUL = 0;
const LF = 0x0a;
const CR = 0x0d;

/** What every command of the protocol looks like: what is not one is another thing answering. */
const COMMAND = /^[A-Z]+$/u;

/**
 * Reads frames off bytes cut anywhere: inside a character, a header or before the final NUL. The
 * line breaks between frames are beats and are passed over. A frame past the limit is refused as
 * it arrives.
 */
export class StompDecoder {
    private readonly queue = new ByteQueue();
    private command: string | undefined;
    private headers: StompHeader[] = [];
    private inBody = false;
    /** How far the end in hand was already searched for, so no byte is searched twice. */
    private searched = 0;
    /** The bytes of the command and the headers already read of the frame in hand. */
    private read = 0;

    constructor(private readonly maximumBytes: number) {}

    push(chunk: Uint8Array): void {
        this.queue.push(chunk);
    }

    /** The next whole frame, read as the version agreed writes it, or none until more comes. */
    next(version: StompVersion | undefined): StompFrame | undefined {
        const command = this.command ?? this.nextCommand(version);

        if (command === undefined) {
            return undefined;
        }

        this.command = command;
        this.readHeaders(command, version);

        const body = this.inBody ? this.nextBody() : undefined;

        if (body === undefined) {
            return undefined;
        }

        const frame = { command, headers: this.headers, body };

        this.command = undefined;
        this.headers = [];
        this.inBody = false;
        this.read = 0;

        return frame;
    }

    private nextCommand(version: StompVersion | undefined): string | undefined {
        while (this.queue.at(0) === LF || this.queue.at(0) === CR) {
            this.queue.skip(1);
        }

        const command = this.nextLine(version);

        if (command !== undefined && !COMMAND.test(command)) {
            throw new StompProtocolError(this.breach(version), 'what arrived is no STOMP frame');
        }

        return command;
    }

    /** Bytes that read as no frame before a version is agreed come from no broker at all. */
    private breach(version: StompVersion | undefined): 'protocol' | 'foreign' {
        return version === undefined && this.command === undefined ? 'foreign' : 'protocol';
    }

    /** The header lines that came, up to the blank one that opens the body. */
    private readHeaders(command: string, version: StompVersion | undefined): void {
        const read = headerReader(command, version);

        while (!this.inBody) {
            const line = this.nextLine(version);

            if (line === undefined) {
                return;
            }

            if (line === '') {
                this.inBody = true;

                return;
            }

            const colon = line.indexOf(':');

            if (colon === -1) {
                throw new StompProtocolError('protocol', 'a header line has no colon');
            }

            this.headers.push([read(line.slice(0, colon)), read(line.slice(colon + 1))]);
        }
    }

    /**
     * One line of the command or a header. Only 1.2 ends a line with a carriage return too; before
     * a version is agreed the server may be a 1.2 one.
     */
    private nextLine(version: StompVersion | undefined): string | undefined {
        const end = this.queue.indexOf(LF, this.searched);
        const seen = end === -1 ? this.queue.length : end;

        if (this.queue.indexOf(NUL, this.searched, seen) !== -1) {
            throw new StompProtocolError(
                this.breach(version),
                'a frame ended before its headers did',
            );
        }

        this.assertFits(this.read + seen);

        if (end === -1) {
            this.searched = seen;

            return undefined;
        }

        const returned = version !== '1.0' && version !== '1.1' && this.queue.at(end - 1) === CR;
        const line = utf8Of(this.queue.take(end).subarray(0, returned ? -1 : undefined));

        this.queue.skip(1);
        this.searched = 0;
        this.read += end + 1;

        if (line === undefined) {
            throw new StompProtocolError(this.breach(version), 'a header line is not UTF-8');
        }

        return line;
    }

    private nextBody(): Uint8Array | undefined {
        const declared = headerOf({ headers: this.headers }, 'content-length');
        const length = declared === undefined ? this.nulAt() : this.declaredLength(declared);

        if (length === undefined) {
            return undefined;
        }

        const body = this.queue.take(length);

        this.queue.skip(1);
        this.searched = 0;

        return body;
    }

    /** The length of a body that ends at its first NUL. */
    private nulAt(): number | undefined {
        const end = this.queue.indexOf(NUL, this.searched);

        this.assertFits(this.read + (end === -1 ? this.queue.length : end));

        if (end === -1) {
            this.searched = this.queue.length;

            return undefined;
        }

        return end;
    }

    /** The length the server announced, once that many bytes and the NUL after them are here. */
    private declaredLength(declared: string): number | undefined {
        if (!/^\d+$/u.test(declared)) {
            throw new StompProtocolError('protocol', 'content-length is not a number of bytes');
        }

        const length = Number(declared);

        this.assertFits(this.read + length);

        if (this.queue.length <= length) {
            return undefined;
        }

        if (this.queue.at(length) !== NUL) {
            throw new StompProtocolError('protocol', 'no NUL after the announced body');
        }

        return length;
    }

    private assertFits(bytes: number): void {
        if (bytes > this.maximumBytes) {
            const limit = String(this.maximumBytes);

            throw new StompProtocolError('too-large', `a frame passed the limit of ${limit} bytes`);
        }
    }
}
