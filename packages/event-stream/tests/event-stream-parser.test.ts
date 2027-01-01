import { describe, expect, it } from 'vitest';

import { EventStreamParser, type StreamEvent } from '../src/event-stream-parser.js';
import { EventTooLargeError } from '../src/event-too-large-error.js';
import type { Resumption } from '../src/resumption.js';

const ROOMY = 1024;

function read(chunks: Uint8Array[], maximumBytes = ROOMY, resumption?: Resumption) {
    const events: StreamEvent[] = [];
    const parser = new EventStreamParser(
        (event) => {
            events.push(event);
        },
        maximumBytes,
        resumption,
    );

    for (const chunk of chunks) {
        parser.push(chunk);
    }

    return { events, lastEventId: parser.lastEventId, retryMs: parser.retryMs };
}

function readText(text: string, maximumBytes?: number) {
    return read([Buffer.from(text)], maximumBytes);
}

/** Every kind of line and every kind of ending, with characters of two, three and four bytes. */
const STREAM = Buffer.from(
    '\uFEFF: hello\r\nretry: 250\revent: price\nid: 7\r\ndata: ñandú €\r\ndata:  𝄞\n\r\n' +
        'data\rdata\r\r: still here\ndata: last\r\n\r\ndata: half',
);

const READ = {
    events: [
        { data: 'ñandú €\n 𝄞', event: 'price', eventId: '7' },
        { data: '\n' },
        { data: 'last' },
    ],
    lastEventId: '7',
    retryMs: 250,
};

describe('reading an event stream', () => {
    it('reads the lines, the fields and the ends of a whole stream', () => {
        expect(read([STREAM])).toEqual(READ);
    });

    it('reads the same from a stream cut in two anywhere', () => {
        const cuts = Array.from({ length: STREAM.length + 1 }, (_, at) =>
            read([STREAM.subarray(0, at), STREAM.subarray(at)]),
        );

        expect(cuts).toEqual(cuts.map(() => READ));
    });

    it('reads the same fed a byte at a time, empty chunks between', () => {
        const bytes = [...STREAM].flatMap((byte) => [Uint8Array.of(byte), Uint8Array.of()]);

        expect(read(bytes)).toEqual(READ);
    });

    it('drops only the byte order mark that opens the stream', () => {
        expect(readText('\uFEFFdata: a\n\n\uFEFFdata: b\n\n').events).toEqual([{ data: 'a' }]);
    });

    it('takes one space after the colon, and no more', () => {
        expect(readText('data:a\n\ndata:  b\n\n').events).toEqual([{ data: 'a' }, { data: ' b' }]);
    });

    it('names the event only when it is not the default one', () => {
        const read = readText('event: message\ndata: a\n\nevent:\ndata: b\n\n');

        expect(read.events).toEqual([{ data: 'a' }, { data: 'b' }]);
    });

    it('lets no event without data out, and its name with it', () => {
        expect(readText('event: lost\n\ndata: a\n\n').events).toEqual([{ data: 'a' }]);
    });

    it('ignores the fields it does not know and the comments', () => {
        expect(readText(': data: no\nother: x\ndata : y\ndata: a\n\n').events).toEqual([
            { data: 'a' },
        ]);
    });

    it('says the id of a block once, and remembers it for the ones after', () => {
        const read = readText('id: 1\ndata: a\n\ndata: b\n\n');

        expect(read.events).toEqual([{ data: 'a', eventId: '1' }, { data: 'b' }]);
        expect(read.lastEventId).toBe('1');
    });

    it('keeps the id of a block that carried no data', () => {
        expect(readText('id: 9\n\n')).toMatchObject({ events: [], lastEventId: '9' });
    });

    it('forgets the id when the server sends an empty one', () => {
        const read = readText('id: 1\ndata: a\n\nid\ndata: b\n\n');

        expect(read.events).toEqual([{ data: 'a', eventId: '1' }, { data: 'b' }]);
        expect(read.lastEventId).toBe('');
    });

    it('ignores an id with a NUL in it', () => {
        expect(readText('id: 1\n\nid: 2\u0000\ndata: a\n\n')).toMatchObject({
            events: [{ data: 'a' }],
            lastEventId: '1',
        });
    });

    it.each(['soon', '-1', '1.5', '', ' 100'])('ignores a retry of %j', (value) => {
        expect(readText(`retry:  ${value}\n\n`).retryMs).toBeUndefined();
    });

    /** What arrived of a block the stream never closed was never said. */
    it('loses the block still open, its id with it', () => {
        expect(readText('id: 1\ndata: a\n\nid: 2\ndata: b\n')).toMatchObject({
            events: [{ data: 'a', eventId: '1' }],
            lastEventId: '1',
        });
    });

    it('starts from what the stream before it left', () => {
        const resumed = read([Buffer.from('data: a\n\n')], ROOMY, {
            lastEventId: '4',
            retryMs: 30,
        });

        expect(resumed).toEqual({ events: [{ data: 'a' }], lastEventId: '4', retryMs: 30 });
    });
});

describe('the size an event may be', () => {
    it('admits data of exactly the limit, over one line or several', () => {
        expect(readText('data: abcd\n\n', 4).events).toEqual([{ data: 'abcd' }]);
        expect(readText('data: ab\ndata: c\n\n', 4).events).toEqual([{ data: 'ab\nc' }]);
    });

    it.each([
        ['one line', 'data: abcde\n\n'],
        ['several lines', 'data: ab\ndata: cd\n\n'],
        ['bytes, not characters', 'data: ñññ\n\n'],
        ['lines that hold nothing', 'data\n'.repeat(6)],
        ['a line that never ends', `data: ${'a'.repeat(5)}`],
    ])('refuses more than the limit in %s', (_, text) => {
        expect(() => readText(text, 4)).toThrow(EventTooLargeError);
    });

    it('hands over what came before the event that does not fit', () => {
        const events: StreamEvent[] = [];
        const parser = new EventStreamParser((event) => events.push(event), 4);

        expect(() => {
            parser.push(Buffer.from('data: ok\n\ndata: too large\n\n'));
        }).toThrow('larger than 4 bytes');
        expect(events).toEqual([{ data: 'ok' }]);
    });

    it('counts no comment, however long, cut in pieces or not', () => {
        const chunks = [':', 'x'.repeat(50), 'y'.repeat(50), '\n', `: ${'z'.repeat(50)}\n`];

        expect(
            read(
                [...chunks, 'data: a\n\n'].map((chunk) => Buffer.from(chunk)),
                4,
            ).events,
        ).toEqual([{ data: 'a' }]);
    });
});

describe('skipping the events that do not fit', () => {
    function skipping(chunks: string[], maximumBytes = 4) {
        const events: StreamEvent[] = [];
        let skipped = 0;
        const parser = new EventStreamParser(
            (event) => {
                events.push(event);
            },
            maximumBytes,
            {},
            () => {
                skipped += 1;
            },
        );

        for (const chunk of chunks) {
            parser.push(Buffer.from(chunk));
        }

        return { events, skipped, lastEventId: parser.lastEventId };
    }

    const STREAM_WITH_LARGE =
        'data: ok\n\nevent: big\ndata: too large\ndata: and more\n\ndata: ab\ndata: cd\n\n' +
        'data: end\n\n';

    const SKIPPED = { events: [{ data: 'ok' }, { data: 'end' }], skipped: 2 };

    it('drops the whole block of one, says it once and reads on', () => {
        expect(skipping([STREAM_WITH_LARGE])).toMatchObject(SKIPPED);
    });

    it('drops the same fed a character at a time', () => {
        expect(skipping(Array.from(STREAM_WITH_LARGE))).toMatchObject(SKIPPED);
    });

    it('reads nothing of a dropped block as an event, a line that never ends included', () => {
        const chunks = ['data: ', 'x'.repeat(50), 'data: no', '\n: note\n', '\ndata: end\n\n'];

        expect(skipping(chunks)).toMatchObject({ events: [{ data: 'end' }], skipped: 1 });
    });

    it('resumes after the id a dropped block had already carried', () => {
        expect(skipping(['id: 7\ndata: too large\n\n'])).toMatchObject({
            events: [],
            lastEventId: '7',
        });
    });
});
