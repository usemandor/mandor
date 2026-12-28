import { describe, expect, it, vi } from 'vitest';

import { openClash } from '../../src/clash/read-clash.js';
import type * as RenderValue from '../../src/parts/render-value.js';
import type * as PlainObject from '../../src/value/plain-object.js';

/** What opening a file costs, counted in rows written and keys read: a clock would not hold. */
const work = vi.hoisted(() => ({ done: 0 }));

vi.mock('../../src/parts/render-value.js', async (importOriginal) => {
    const real = await importOriginal<typeof RenderValue>();

    return {
        ...real,
        renderValue: (value: unknown, holder: string) => {
            const lines = real.renderValue(value, holder);

            work.done += lines.length;

            return lines;
        },
    };
});

vi.mock('../../src/value/plain-object.js', async (importOriginal) => {
    const real = await importOriginal<typeof PlainObject>();

    return {
        ...real,
        ownValue: (record: Record<string, unknown>, key: string) => {
            work.done += 1;

            return real.ownValue(record, key);
        },
    };
});

/** A list of rows where every one of them was changed by both sides, each its own way. */
function rows(count: number, side: string): string {
    const each = Array.from(
        { length: count },
        (_, at) => `  - key: H${String(at)}\n    value: ${side}${String(at)}\n`,
    );

    return `headers:\n${each.join('')}`;
}

function workToOpen(count: number): number {
    work.done = 0;

    const opened = openClash({
        path: 'workspaces/w/collections/c/login.yaml',
        base: rows(count, 'a'),
        ours: rows(count, 'b'),
        theirs: rows(count, 'c'),
    });

    expect(opened?.units).toHaveLength(count);

    return work.done;
}

describe('the cost of opening a file in conflict', () => {
    it('grows with the number of clashes, not with its square', () => {
        // Four times the clashes: about four times the work, where the square would be sixteen.
        const small = workToOpen(100);

        expect(workToOpen(400)).toBeLessThan(5 * small);
    });
});
