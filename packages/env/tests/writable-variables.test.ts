import type { Variable } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { followRow, savedRowOf } from '../src/lib/saved-rows.js';
import { blocksTheWrite, fileList } from '../src/lib/writable-variables.js';

const HOST: Variable = { enabled: true, name: 'host', secret: false, value: 'api.test' };
const TOKEN: Variable = { enabled: true, name: 'token', secret: true, value: '' };

/** A row as a read of the disk hands it: an object of its own, with no edit behind it. */
function read(variable: Variable): Variable {
    return { ...variable };
}

/** What an edit of a row makes of it, the way the table hands it back. */
function edited(before: Variable | undefined, changes: Partial<Variable>): Variable {
    const after = { ...(before ?? { ...HOST, name: '', value: '' }), ...changes };

    followRow(before, after);

    return after;
}

describe('the variables a list can be written with', () => {
    it('lets a wholly empty row pass and leaves it out of the file', () => {
        const empty = { ...HOST, name: '', value: '' };

        expect(blocksTheWrite(empty)).toBe(false);
        expect(fileList([HOST, empty])).toMatchObject({ variables: [HOST], whole: false });
    });

    it('leaves out a line the file never held and writes every other', () => {
        const half = edited(undefined, { value: 'api.test' });

        expect(blocksTheWrite(half)).toBe(true);
        expect(fileList([HOST, half])).toMatchObject({ variables: [HOST], whole: false });
    });

    it('keeps what a row had while its name cannot be used', () => {
        const half = edited(read(HOST), { name: 'two words', value: 'otro' });

        expect(fileList([half]).variables).toEqual([HOST]);
    });

    it('keeps what a row had once that was written', () => {
        const renamed = edited(read(HOST), { name: 'host2' });

        fileList([renamed]).landed();

        expect(fileList([edited(renamed, { name: '' })]).variables).toEqual([
            { ...HOST, name: 'host2' },
        ]);
    });

    it('forgets a row the person emptied once the file let it go', () => {
        const emptied = edited(read(HOST), { name: '', value: '' });

        fileList([emptied]).landed();

        expect(fileList([edited(emptied, { value: 'nuevo' })]).variables).toEqual([]);
    });

    it('keeps a secret that lost only its name', () => {
        expect(fileList([edited(read(TOKEN), { name: '' })]).variables).toEqual([TOKEN]);
    });

    it('takes the value out of the file of a row marked secret while half typed', () => {
        const half = edited(read(HOST), { name: 'two words', secret: true, value: 'otro' });

        expect(fileList([half]).variables).toEqual([{ ...HOST, secret: true }]);
    });

    it('remembers no value of a secret it wrote', () => {
        const typed = edited(read(TOKEN), { value: 'clave' });

        fileList([typed]).landed();

        expect(savedRowOf(typed)).toEqual(TOKEN);
    });

    it('writes a list of good names as it is', () => {
        expect(fileList([HOST])).toMatchObject({ variables: [HOST], whole: true });
    });
});
