import type { Variable } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { rulingRow } from '../src/lib/ruling-row.js';

function row(value: string, enabled: boolean): Variable {
    return { name: 'host', value, enabled, secret: false };
}

describe('the row that speaks for a name', () => {
    it('is the last one switched on, the one a send takes', () => {
        const rows = [row('a', true), row('b', true), row('c', false)];

        expect(rulingRow(rows, 'host')).toBe(rows[1]);
    });

    it('is the last one written while all of them are off', () => {
        const rows = [row('a', false), row('b', false)];

        expect(rulingRow(rows, 'host')).toBe(rows[1]);
    });

    it('is none for a name nobody declares', () => {
        expect(rulingRow([row('a', true)], 'token')).toBeUndefined();
    });
});
