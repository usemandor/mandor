import { describe, expect, it } from 'vitest';

import {
    repeatedNames,
    type HeaderRow,
} from '../../../../../src/renderer/features/connections/lib/header-rows.js';

function row(id: string, name: string, value: string): HeaderRow {
    return { id, name, value };
}

describe('the lines a set of headers is edited as', () => {
    it('reports the name two lines claim at once', () => {
        const repeated = repeatedNames([row('0', 'X-Trace', '1'), row('1', 'X-Trace', '2')]);

        expect([...repeated]).toEqual(['X-Trace']);
    });

    it('holds nothing against several lines that are still unnamed', () => {
        const repeated = repeatedNames([row('0', '', ''), row('1', '', '')]);

        expect([...repeated]).toEqual([]);
    });
});
