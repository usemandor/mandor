import { describe, expect, it } from 'vitest';

import {
    cellColumnsOf,
    filledKeyValueLines,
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

describe('a line filled with several parts at once', () => {
    it('takes the first and leaves a line like it after it for each of the others', () => {
        const lines = [
            line('0', 'upload', '', { contentType: 'image/png', kind: 'file' }),
            line('1', 'note', 'x'),
        ];

        expect(filledKeyValueLines(lines, '0', [{ value: 'a' }, { value: 'b' }])).toEqual([
            line('0', 'upload', 'a', { contentType: 'image/png', kind: 'file' }),
            line('2', 'upload', 'b', { contentType: 'image/png', kind: 'file' }),
            line('1', 'note', 'x'),
        ]);
    });

    it('leaves the lines as they are for a line that is gone', () => {
        const lines = [line('0', 'note', 'x')];

        expect(filledKeyValueLines(lines, '7', [{ value: 'a' }])).toBe(lines);
        expect(filledKeyValueLines(lines, '0', [])).toBe(lines);
    });
});
