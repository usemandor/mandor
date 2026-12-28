import { describe, expect, it } from 'vitest';

import {
    bulkTextOf,
    linesOfBulk,
    type BulkMemory,
} from '../src/components/key-value/key-value-bulk-rows.js';
import type { KeyValueLine } from '../src/components/key-value/key-value-line.js';

function line(
    id: string,
    name: string,
    value = '',
    extra: Partial<KeyValueLine> = {},
): KeyValueLine {
    return { disabled: false, id, name, value, ...extra };
}

/** What the text remembers once it left these lines out. */
function memoryOf(...lines: readonly KeyValueLine[]): BulkMemory {
    return linesOfBulk('', lines).memory;
}

function goneOf({ gone }: BulkMemory): KeyValueLine[] {
    return gone.map((row) => row.line);
}

describe('the bulk text of a key-value table', () => {
    it('says one pair per line, the disabled ones commented out', () => {
        const text = bulkTextOf([
            line('0', 'start', '2024-07-16'),
            line('1', 'end', '2024-08-16', { disabled: true }),
        ]);

        expect(text).toBe('start:2024-07-16\n//end:2024-08-16');
    });

    it('reads the text back, keeping what each named line already was', () => {
        const previous = [
            line('0', 'start', '2024-07-16', {
                description: 'Fecha de inicio',
                meta: { type: 'string' as const },
            }),
            line('1', 'end', '2024-08-16'),
        ];
        const { lines: read, memory } = linesOfBulk(
            'start:2024-07-20\n//start-old:x\nnuevo:1',
            previous,
        );

        expect(read).toHaveLength(3);
        expect(goneOf(memory)).toEqual([previous[1]]);
        expect(read.map((each) => each.id)).toEqual(['0', '2', '3']);
        expect(read[0]).toMatchObject({
            description: 'Fecha de inicio',
            disabled: false,
            id: '0',
            meta: { type: 'string' },
            name: 'start',
            value: '2024-07-20',
        });
        expect(read[1]).toMatchObject({ disabled: true, name: 'start-old' });
    });

    it('turns the comment into the switch: a commented line comes back disabled', () => {
        const { lines: read } = linesOfBulk('//a:1\nb:2', [
            line('0', 'a', '1'),
            line('1', 'b', '2'),
        ]);

        expect(read[0]?.disabled).toBe(true);
        expect(read[1]?.disabled).toBe(false);
    });

    it('skips the blank lines and keeps a line without colon as a bare key', () => {
        const { lines: read } = linesOfBulk('a:1\n\nsola', []);

        expect(read).toHaveLength(2);
        expect(read[1]).toMatchObject({ name: 'sola', value: '' });
    });

    it('keeps the line when its name is written over and nothing else is left to take the place', () => {
        const start = line('0', 'start', '1', { description: 'Inicio' });
        const { lines, memory } = linesOfBulk('begin:1', [start]);

        expect(lines).toEqual([{ ...start, name: 'begin' }]);
        expect(goneOf(memory)).toEqual([]);
    });

    it('leaves the contract with the old name when a line is renamed, and gives it back with it', () => {
        const typed = line('0', 'start', '1', {
            description: 'Inicio',
            required: true,
            schema: '{"type":"integer"}',
        });
        const { lines, memory } = linesOfBulk('begin:1', [typed]);

        expect(lines).toEqual([line('0', 'begin', '1', { description: 'Inicio' })]);
        expect(goneOf(memory)).toEqual([typed]);

        const back = linesOfBulk('begin:1\nstart:1', lines, memory);

        expect(back.lines).toEqual([lines[0], { ...typed, id: '1' }]);
    });

    it('gives each of two lines with one name the line it was when they change places', () => {
        const first = line('0', 'a', '1', { description: 'uno' });
        const second = line('1', 'a', '2', { description: 'dos' });
        const { lines } = linesOfBulk('a:2\na:1', [first, second]);

        expect(lines[0]).toBe(second);
        expect(lines[1]).toBe(first);
    });

    it('lets go of a line the text leaves out, and brings it back whole when the text says it again', () => {
        const kept = line('0', 'a', '1');
        const left = line('1', 'b', '2', { description: 'dos', meta: { type: 'number' } });
        const out = linesOfBulk('a:1', [kept, left]);

        expect(out.lines).toEqual([kept]);
        expect(goneOf(out.memory)).toEqual([left]);

        const back = linesOfBulk('a:1\nb:2', out.lines, out.memory);

        expect(back.lines).toEqual([kept, left]);
        expect(goneOf(back.memory)).toEqual([]);
    });
});

describe('the rows of the bulk text that a pair of `key:value` cannot say', () => {
    const multiline = line('0', 'a', 'x\ny');
    const colon = line('1', 'a:b', 'v');
    const spaced = line('2', 'c', '1  ');
    const slashed = line('3', '//x', 'v');
    const rest = line('4', 'z', '1');

    it('leaves every row as it was when the text says what it said', () => {
        const rows = [multiline, colon, spaced, slashed, rest];
        const { lines, memory } = linesOfBulk(bulkTextOf(rows), rows);

        expect(goneOf(memory)).toEqual([]);
        expect(lines).toHaveLength(rows.length);
        rows.forEach((row, at) => {
            expect(lines[at]).toBe(row);
        });
    });

    it('does not read again the rows around the one that was written in', () => {
        const rows = [multiline, colon, spaced, slashed, rest];
        const text = bulkTextOf(rows).replace('z:1', 'z:12');
        const { lines } = linesOfBulk(text, rows);

        expect(lines.slice(0, 4)).toEqual(rows.slice(0, 4));
        lines.slice(0, 4).forEach((row, at) => {
            expect(row).toBe(rows[at]);
        });
        expect(lines[4]).toEqual({ ...rest, value: '12' });
    });

    it('does not read again the rows after the one written in, either', () => {
        const rows = [rest, multiline, colon, spaced, slashed];
        const text = bulkTextOf(rows).replace('z:1', 'z:12');
        const { lines } = linesOfBulk(text, rows);

        expect(lines[0]).toEqual({ ...rest, value: '12' });
        lines.slice(1).forEach((row, at) => {
            expect(row).toBe(rows[at + 1]);
        });
    });

    it('reads only what lies between, so a row the text changes still takes what it carried', () => {
        const rows = [
            line('0', 'a', '1'),
            line('1', 'b', '2', { description: 'dos' }),
            line('2', 'c', '3'),
        ];
        const { lines, memory } = linesOfBulk('a:1\nb:20\nextra:7\nc:3', rows);

        expect(goneOf(memory)).toEqual([]);
        expect(lines[0]).toBe(rows[0]);
        expect(lines[1]).toEqual({ ...rows[1], value: '20' });
        expect(lines[2]).toMatchObject({ name: 'extra', value: '7' });
        expect(lines[3]).toBe(rows[2]);
    });
});

describe('the identity of the lines a bulk text leaves in the table', () => {
    it('is the one it was for a line whose value or switch changed, with what it carried', () => {
        const kept = line('3', 'a', '1', { description: 'uno', meta: { type: 'number' } });

        expect(linesOfBulk('//a:2', [kept]).lines).toEqual([
            { ...kept, disabled: true, value: '2' },
        ]);
    });

    it('is, for a new line, the next one after every line of the table, the ones that went too', () => {
        const { lines } = linesOfBulk(
            'a:1\nnew:9\nother:8',
            [line('0', 'a', '1')],
            memoryOf(line('5', 'b', '2')),
        );

        expect(lines.slice(1)).toEqual([line('6', 'new', '9'), line('7', 'other', '8')]);
    });

    it('is its own for a line brought back, when no other line holds it', () => {
        const gone = line('5', 'b', '2', { description: 'dos' });

        expect(linesOfBulk('a:1\nb:2', [line('0', 'a', '1')], memoryOf(gone)).lines[1]).toBe(gone);
    });

    it('is a new one for a line brought back when another line has taken its own', () => {
        const gone = line('1', 'b', '2', { description: 'dos' });
        const { lines } = linesOfBulk(
            'a:1\nb:2\nc:3',
            [line('0', 'a', '1'), line('1', 'c', '3')],
            memoryOf(gone),
        );

        expect(lines.map((each) => each.id)).toEqual(['0', '2', '1']);
        expect(lines[1]).toEqual({ ...gone, id: '2' });
    });

    it('is not, for a line brought back, the one of a line that left in the same change', () => {
        const gone = line('1', 'b', '2', { description: 'dos' });

        expect(linesOfBulk('b:7', [line('1', 'c', '3')], memoryOf(gone)).lines).toEqual([
            { ...gone, id: '2', value: '7' },
        ]);
    });
});

/** A line that counts how many times its id is read: what giving the new ones costs, without a clock. */
class CountedLine implements KeyValueLine {
    static reads = 0;
    readonly disabled = false;
    readonly value = '1';
    readonly #id: string;

    constructor(
        id: number,
        readonly name: string,
    ) {
        this.#id = String(id);
    }

    get id(): string {
        CountedLine.reads += 1;

        return this.#id;
    }
}

/** How many ids are read when the text says twice as many lines as there were, all of them others. */
function readsOf(size: number): number {
    const places = Array.from({ length: size }, (_, at) => at);
    const table = places.map((at) => new CountedLine(at, `old${String(at)}`));

    CountedLine.reads = 0;
    linesOfBulk([...places, ...places].map((at) => `new${String(at)}:x`).join('\n'), table);

    return CountedLine.reads;
}

describe('the cost of giving the new lines an identity', () => {
    it('grows with the lines, not with the new ones times the table', () => {
        expect(readsOf(400)).toBeLessThan(readsOf(100) * 5);
    });
});

describe('a part that sends a file, in the bulk text', () => {
    const PHOTO = line('0', 'upload', '', { kind: 'file', local: { id: 'f1' } });
    const SCAN = line('1', 'upload', '', { kind: 'file', local: { id: 'f2' } });
    const OLD = line('2', 'doc', 'files/aa/c.png', { kind: 'file' });

    it('is said without the file chosen on this computer', () => {
        expect(bulkTextOf([PHOTO, SCAN, OLD])).toBe('upload:\nupload:\ndoc:files/aa/c.png');
    });

    it('keeps each field through a change of another line and of its own key', () => {
        const renamed = linesOfBulk('upload:\nscan:', [PHOTO, SCAN]);
        const written = linesOfBulk('upload:\nscan:\nnote:x', renamed.lines, renamed.memory).lines;

        expect(written).toMatchObject([
            { local: { id: 'f1' }, name: 'upload', value: '' },
            { local: { id: 'f2' }, name: 'scan', value: '' },
            { name: 'note', value: 'x' },
        ]);
    });

    it('takes no path written over a file part', () => {
        const written = linesOfBulk('upload:files/bb/d.png\ndoc:other.png', [PHOTO, OLD]).lines;

        expect(written).toMatchObject([
            { local: { id: 'f1' }, value: '' },
            { value: 'files/aa/c.png' },
        ]);
    });
});
