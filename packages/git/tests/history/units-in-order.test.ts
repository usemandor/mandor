import { describe, expect, it } from 'vitest';

import type { ChangeUnit } from '../../src/history/change-units.js';
import { unitsInOrder } from '../../src/history/units-in-order.js';

function unit(path: string): ChangeUnit {
    const file = { path, status: 'added' as const, before: null, after: 'a' };

    return { kind: 'request', mark: 'added', file };
}

describe('the order the things of a change are asked for in', () => {
    it('goes by path, whatever order git answered, without touching what it was given', () => {
        const given = [unit('b/a.yaml'), unit('a/b.yaml'), unit('a/a.yaml')];

        expect(unitsInOrder(given).map((each) => each.file.path)).toEqual([
            'a/a.yaml',
            'a/b.yaml',
            'b/a.yaml',
        ]);
        expect(given[0]?.file.path).toBe('b/a.yaml');
    });
});
