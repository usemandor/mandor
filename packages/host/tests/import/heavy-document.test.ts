import { describe, expect, it, vi } from 'vitest';

import { createHeavyTurns, memoryToRead } from '../../src/import/heavy-document.js';

const MIB = 1024 * 1024;
const HEAVY = 65 * MIB;

describe('the memory to read a document', () => {
    it('is five times its weight, and never less than that of any other', () => {
        expect(memoryToRead(0, 1024)).toBe(1024);
        expect(memoryToRead(200 * MIB, 1024)).toBe(1024);
        expect(memoryToRead(256 * MIB, 1024)).toBe(1280);
    });
});

describe('the line of heavy documents', () => {
    it('lets a light one through while a heavy one is in hand', async () => {
        const turns = createHeavyTurns();
        const { promise, resolve } = Promise.withResolvers<string>();
        const heavy = turns(HEAVY, () => promise);

        await expect(turns(64 * MIB, () => Promise.resolve('light'))).resolves.toBe('light');

        resolve('heavy');
        await expect(heavy).resolves.toBe('heavy');
    });

    it('takes the next heavy one once the one before it ended, well or not', async () => {
        const turns = createHeavyTurns();
        const { promise, reject } = Promise.withResolvers<never>();
        const second = vi.fn(() => Promise.resolve('second'));
        const failed = expect(turns(HEAVY, () => promise)).rejects.toThrow('no');
        const next = turns(HEAVY, second);

        expect(second).not.toHaveBeenCalled();

        reject(new Error('no'));
        await failed;
        await expect(next).resolves.toBe('second');
    });
});
