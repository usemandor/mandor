import type * as Jsonc from 'jsonc-parser';
import { describe, expect, it, vi } from 'vitest';

import {
    withAllRequired,
    withClosedObjects,
} from '../../src/schema-strictness/schema-strictness.js';

/** How many times the whole text was read; `modify` reads it on every call. */
const reads = vi.hoisted(() => ({ count: 0 }));

vi.mock('jsonc-parser', async (importOriginal) => {
    const real = await importOriginal<typeof Jsonc>();

    function counted<Args extends unknown[], Value>(read: (...args: Args) => Value) {
        return (...args: Args): Value => {
            reads.count += 1;

            return read(...args);
        };
    }

    return {
        ...real,
        modify: counted(real.modify),
        parse: counted(real.parse),
        parseTree: counted(real.parseTree),
    };
});

function schemaOf(objects: number): string {
    const properties = Object.fromEntries(
        Array.from({ length: objects }, (_each, index) => [
            `o${String(index)}`,
            { type: 'object', properties: { a: { type: 'string' } } },
        ]),
    );

    return JSON.stringify({ type: 'object', properties }, null, 2);
}

function readsOf(change: () => string): number {
    reads.count = 0;
    change();

    return reads.count;
}

describe('the cost of a strictness switch', () => {
    it('reads the text as many times for a large schema as for a small one', () => {
        const small = schemaOf(10);
        const large = schemaOf(40);

        expect(readsOf(() => withClosedObjects(large, true))).toBe(
            readsOf(() => withClosedObjects(small, true)),
        );
        expect(readsOf(() => withAllRequired(large, true))).toBe(
            readsOf(() => withAllRequired(small, true)),
        );
    });
});
