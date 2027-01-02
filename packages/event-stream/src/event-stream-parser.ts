import { EventTooLargeError } from './event-too-large-error.js';
import type { Resumption } from './resumption.js';
import { utf8Length } from './utf8-length.js';

/** One event of a stream, as its block carried it. */
export type StreamEvent = {
    data: string;
    /** The name of the event; absent for the default one, `message`. */
    event?: string | undefined;
    /** The id its own block carried; one inherited from an earlier block is not said again. */
    eventId?: string | undefined;
};

/** What the lines since the last blank one have said. */
type Block = { data: string[]; dataBytes: number; name: string; id: string | undefined };

const LINE_END = /\r\n|\r|\n/u;

/** What the line of a value carries besides it, which the size of an event does not count. */
const FIELD_PREFIX_BYTES = 'data: '.length;

const DIGITS = /^\d+$/u;

function emptyBlock(): Block {
    return { data: [], dataBytes: 0, name: '', id: undefined };
}

/**
 * Reads a `text/event-stream` the way the WHATWG standard does, fed with the bytes as they come,
 * cut anywhere. A block is said at its blank line: one still open when the stream ends is lost,
 * its id with it.
 */
export class EventStreamParser {
    /** The id a new stream resumes after; empty once the server reset it. */
    lastEventId: string | undefined;
    /** How long the server asks to be left alone before a new stream. */
    retryMs: number | undefined;

    /** Drops the one byte order mark a stream may open with, and joins characters cut in two. */
    private readonly decoder = new TextDecoder();
    private line = '';
    private lineBytes = 0;
    /** The line still open is a comment: said once, so the line is never read while it grows. */
    private inComment = false;
    /** The open block passed the limit: nothing of it is kept, up to its blank line. */
    private skipping = false;
    /** The last chunk ended its line with a CR, so an LF opening the next one is part of it. */
    private endedOnCr = false;
    private block = emptyBlock();
    private idBuffer: string | undefined;

    private readonly fields = new Map<string, (value: string) => void>([
        [
            'data',
            (value) => {
                this.addData(value);
            },
        ],
        [
            'event',
            (value) => {
                this.block.name = value;
            },
        ],
        [
            'id',
            (value) => {
                this.takeId(value);
            },
        ],
        [
            'retry',
            (value) => {
                this.takeRetry(value);
            },
        ],
    ]);

    constructor(
        private readonly emit: (event: StreamEvent) => void,
        private readonly maximumBytes: number,
        resumption: Resumption = {},
        /** With it, an event past the limit is dropped and told here instead of thrown. */
        private readonly onOversize?: () => void,
    ) {
        this.lastEventId = resumption.lastEventId;
        this.idBuffer = resumption.lastEventId;
        this.retryMs = resumption.retryMs;
    }

    push(chunk: Uint8Array): void {
        const decoded = this.decoder.decode(chunk, { stream: true });

        if (decoded === '') {
            return;
        }

        const text = this.endedOnCr && decoded.startsWith('\n') ? decoded.slice(1) : decoded;
        const [first = '', ...rest] = text.split(LINE_END);

        this.endedOnCr = decoded.endsWith('\r');
        this.hold(first);

        for (const next of rest) {
            this.endLine();
            this.hold(next);
        }
    }

    /** Adds to the line still open, unless the event it belongs to would pass the limit. */
    private hold(part: string): void {
        // A comment says nothing: none of it is kept, however long, and it counts for no event.
        if (this.lineBytes === 0 && part.startsWith(':')) {
            this.inComment = true;
        }

        if (this.inComment) {
            return;
        }

        this.lineBytes += utf8Length(part);

        if (this.skipping) {
            return;
        }

        this.line += part;
        this.assertFits(this.block.dataBytes + this.lineBytes - FIELD_PREFIX_BYTES);
    }

    private assertFits(bytes: number): void {
        if (bytes <= this.maximumBytes) {
            return;
        }

        if (this.onOversize === undefined) {
            throw new EventTooLargeError(this.maximumBytes);
        }

        this.skipping = true;
        this.line = '';
        this.block = emptyBlock();
        this.onOversize();
    }

    private endLine(): void {
        const line = this.line;
        const blank = this.lineBytes === 0;

        this.line = '';
        this.lineBytes = 0;

        if (this.inComment) {
            this.inComment = false;

            return;
        }

        if (this.skipping && !blank) {
            return;
        }

        // The blank line of a dropped block dispatches the empty one left in its place.
        this.skipping = false;
        this.read(line);
    }

    private read(line: string): void {
        if (line === '') {
            this.dispatch();

            return;
        }

        const colon = line.indexOf(':');
        const name = colon === -1 ? line : line.slice(0, colon);
        const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /u, '');

        this.fields.get(name)?.(value);
    }

    private addData(value: string): void {
        const separator = this.block.data.length === 0 ? 0 : 1;

        this.block.data.push(value);
        this.block.dataBytes += utf8Length(value) + separator;
        this.assertFits(this.block.dataBytes);
    }

    private takeId(value: string): void {
        if (value.includes('\0')) {
            return;
        }

        this.idBuffer = value;
        this.block.id = value;
    }

    private takeRetry(value: string): void {
        if (DIGITS.test(value)) {
            this.retryMs = Number(value);
        }
    }

    private dispatch(): void {
        const { data, name, id } = this.block;

        this.block = emptyBlock();
        this.lastEventId = this.idBuffer;

        if (data.length === 0) {
            return;
        }

        this.emit({
            data: data.join('\n'),
            ...(name === '' || name === 'message' ? {} : { event: name }),
            ...(id === undefined || id === '' ? {} : { eventId: id }),
        });
    }
}
