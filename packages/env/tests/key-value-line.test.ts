import { describe, expect, it } from 'vitest';

import {
    bulkTextOf,
    cellColumnsOf,
    linesOfBulk,
    moveKeyValueLine,
    type KeyValueLine,
} from '../src/components/key-value/key-value-line.js';

function line(
    id: string,
    name: string,
    value = '',
    extra: Partial<KeyValueLine> = {},
): KeyValueLine {
    return {
        disabled: false,
        id,
        name,
        value,
        ...extra,
    };
}

describe('the lines of a key-value table', () => {
    it('carries a line to its new place and closes the gap it left', () => {
        const moved = moveKeyValueLine([line('0', 'a'), line('1', 'b'), line('2', 'c')], '0', 2);

        expect(moved.map((each) => each.id)).toEqual(['1', '2', '0']);
    });

    it('keeps the list when the line to carry is not there, and binds the place it lands on', () => {
        const lines = [line('0', 'a'), line('1', 'b')];

        expect(moveKeyValueLine(lines, 'x', 5).map((each) => each.id)).toEqual(['0', '1']);
        expect(moveKeyValueLine(lines, '0', 9).map((each) => each.id)).toEqual(['1', '0']);
    });

    it('names the cells the columns in force lay out, the key never moving', () => {
        expect(cellColumnsOf({ description: true, value: true })).toEqual([
            'key',
            'value',
            'description',
        ]);
        expect(cellColumnsOf({ description: false, value: true })).toEqual(['key', 'value']);
        expect(cellColumnsOf({ description: true, value: false })).toEqual(['key', 'description']);
    });
});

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
        const { gone, lines: read } = linesOfBulk(
            'start:2024-07-20\n//start-old:x\nnuevo:1',
            previous,
        );

        expect(read).toHaveLength(3);
        expect(gone).toEqual([previous[1]]);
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
        const { gone, lines } = linesOfBulk('begin:1', [start]);

        expect(lines).toEqual([{ ...start, name: 'begin' }]);
        expect(gone).toEqual([]);
    });

    it('leaves the contract with the old name when a line is renamed, and gives it back with it', () => {
        const typed = line('0', 'start', '1', {
            description: 'Inicio',
            required: true,
            schema: '{"type":"integer"}',
        });
        const { gone, lines } = linesOfBulk('begin:1', [typed]);

        expect(lines).toEqual([line('0', 'begin', '1', { description: 'Inicio' })]);
        expect(gone).toEqual([typed]);

        const back = linesOfBulk('begin:1\nstart:1', lines, gone);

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
        expect(out.gone).toEqual([left]);

        const back = linesOfBulk('a:1\nb:2', out.lines, out.gone);

        expect(back.lines).toEqual([kept, left]);
        expect(back.gone).toEqual([]);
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
        const { gone, lines } = linesOfBulk(bulkTextOf(rows), rows);

        expect(gone).toEqual([]);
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
        const { gone, lines } = linesOfBulk('a:1\nb:20\nextra:7\nc:3', rows);

        expect(gone).toEqual([]);
        expect(lines[0]).toBe(rows[0]);
        expect(lines[1]).toEqual({ ...rows[1], value: '20' });
        expect(lines[2]).toMatchObject({ name: 'extra', value: '7' });
        expect(lines[3]).toBe(rows[2]);
    });
});
