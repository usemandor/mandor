import { describe, expect, it } from 'vitest';

import { applyAllOrNone, type DiskStep } from '../../src/disk/all-or-none.js';

/** Changes that write down what was done to them; those named `bad` are refused. */
function recorded(done: string[]) {
    return (file: string): DiskStep => ({
        file,
        apply: () => {
            done.push(`+${file}`);

            return file.startsWith('bad') ? Promise.reject(new Error(file)) : Promise.resolve();
        },
        revert: () => {
            done.push(`-${file}`);

            return Promise.resolve();
        },
    });
}

describe('changes made all or none', () => {
    it('are all made, stage by stage', async () => {
        const done: string[] = [];
        const change = recorded(done);

        await expect(
            applyAllOrNone([[change('a'), change('b')], [change('c')]]),
        ).resolves.toBeUndefined();
        expect(done).toEqual(['+a', '+b', '+c']);
    });

    it('takes back what landed, the last first, and starts no later stage', async () => {
        const done: string[] = [];
        const change = recorded(done);
        const stopped = await applyAllOrNone([
            [change('a')],
            [change('bad'), change('b'), change('bad2')],
            [change('never')],
        ]);

        expect(stopped).toMatchObject({ file: 'bad', left: [] });
        expect(done).toEqual(['+a', '+bad', '+b', '+bad2', '-b', '-a']);
    });

    it('has nothing to take back of a step that says no way', async () => {
        const stopped = await applyAllOrNone([
            [{ file: 'last', apply: () => Promise.resolve() }, recorded([])('bad')],
        ]);

        expect(stopped).toMatchObject({ file: 'bad', left: [] });
    });
});
