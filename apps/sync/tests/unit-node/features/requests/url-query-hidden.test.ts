import type { RequestLine } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    isHiddenLine,
    withHiddenLines,
} from '../../../../src/renderer/features/requests/lib/url-query-hidden.js';

function line(key: string, enabled = true): RequestLine {
    return { enabled, key, value: '' };
}

function keysOf(lines: readonly RequestLine[]): string[] {
    return lines.map((each) => each.key);
}

describe('what the bar does not show', () => {
    it('is a row switched off, and one with neither key nor value', () => {
        expect(isHiddenLine({ enabled: false, key: 'a', value: '1' })).toBe(true);
        expect(isHiddenLine({ enabled: true, key: '', value: '' })).toBe(true);
        expect(isHiddenLine({ enabled: true, key: 'a', value: '' })).toBe(false);
        expect(isHiddenLine({ enabled: true, key: '', value: '1' })).toBe(false);
    });
});

describe('the rows the bar does not show', () => {
    const a = line('a');
    const off = line('off', false);
    const b = line('b');
    const previous = [a, off, b];

    it('come back behind the row they had in front', () => {
        const shown = [
            { at: 0, line: a },
            { at: 2, line: b },
        ];

        expect(keysOf(withHiddenLines(previous, shown))).toEqual(['a', 'off', 'b']);
        expect(withHiddenLines(previous, shown)[1]).toBe(off);
    });

    it('come back at the start when no row stood in front of them', () => {
        expect(keysOf(withHiddenLines([off, a], [{ at: 1, line: a }]))).toEqual(['off', 'a']);
        expect(keysOf(withHiddenLines([off], []))).toEqual(['off']);
    });

    it('follow the row in front of them to the place it took', () => {
        const shown = [
            { at: 2, line: b },
            { at: 0, line: a },
        ];

        expect(keysOf(withHiddenLines(previous, shown))).toEqual(['b', 'a', 'off']);
    });

    it('stay behind the nearest row still shown when the one in front of them left', () => {
        const shown = [
            { at: 2, line: b },
            { at: undefined, line: line('n') },
        ];

        expect(keysOf(withHiddenLines(previous, shown))).toEqual(['off', 'b', 'n']);
    });

    it('keep their order, whatever the others do', () => {
        const x = line('x', false);
        const y = line('y', false);
        const rows = [a, x, b, y];

        expect(
            keysOf(
                withHiddenLines(rows, [
                    { at: 2, line: b },
                    { at: 0, line: a },
                ]),
            ),
        ).toEqual(['b', 'a', 'x', 'y']);
        expect(keysOf(withHiddenLines(rows, []))).toEqual(['x', 'y']);
    });

    it('leave the rows that are shown as they come, and the ones switched on that are not, out', () => {
        const gone = line('gone');

        expect(keysOf(withHiddenLines([a, gone, off], [{ at: 0, line: a }]))).toEqual(['a', 'off']);
    });
});
