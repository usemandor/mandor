import { describe, expect, it } from 'vitest';

import { createReadMemory, READ_MEMORY_BYTES } from '../../src/import/read-memory.js';

describe('the memory of what was read', () => {
    it('keeps up to 64 MiB of source', () => {
        expect(READ_MEMORY_BYTES).toBe(64 * 1024 * 1024);
    });

    it('forgets the one used longest ago once past its limit', () => {
        const memory = createReadMemory<string>(10);

        memory.keep('a', 'A', 4);
        memory.keep('b', 'B', 4);

        expect(memory.take('a')).toBe('A');

        memory.keep('c', 'C', 4);

        expect(memory.take('b')).toBeUndefined();
        expect(memory.take('a')).toBe('A');
        expect(memory.take('c')).toBe('C');
    });

    it('keeps nothing that alone is past the limit', () => {
        const memory = createReadMemory<string>(10);

        memory.keep('a', 'A', 4);
        memory.keep('huge', 'H', 11);

        expect(memory.take('huge')).toBeUndefined();
    });

    it('frees what is dropped or kept again', () => {
        const memory = createReadMemory<string>(10);

        memory.keep('a', 'A', 6);
        memory.keep('a', 'A2', 6);
        memory.drop('a');
        memory.drop('gone');
        memory.keep('b', 'B', 10);

        expect(memory.take('a')).toBeUndefined();
        expect(memory.take('b')).toBe('B');
    });
});
