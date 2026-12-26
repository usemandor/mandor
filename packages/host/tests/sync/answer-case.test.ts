import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { writeAnswers } from '../../src/sync/answer-case.js';
import { machinesOf, pending, removeMachines, type TwoMachines } from './two-machines.js';

const seeded = machinesOf({ 'a.txt': 'a\n', 'b.txt': 'b\n' });

let machines: TwoMachines;

afterEach(async () => {
    await removeMachines(machines);
});

describe('laying the answers over a merge (answer-case)', () => {
    it('removes what was left before writing, so no answer is taken by another', async () => {
        machines = await seeded();

        const { root } = machines.mine;
        const touched = await writeAnswers(root, [
            { path: 'b.txt', left: ['a.txt'], text: 'moved here\n', ask: null },
            { path: 'a.txt', left: [], text: 'new one\n', ask: null },
        ]);

        expect(touched).toEqual(['a.txt', 'b.txt', 'a.txt']);
        await expect(readFile(join(root, 'a.txt'), 'utf8')).resolves.toBe('new one\n');
        expect(await pending(root)).toBe('M  a.txt\nM  b.txt\n');
    });
});
