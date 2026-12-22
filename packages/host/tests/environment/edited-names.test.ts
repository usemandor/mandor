import type { Variable } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { editedNames } from '../../src/environment/edited-names.js';

function variable(name: string, value: string, more: Partial<Variable> = {}): Variable {
    return { name, value, enabled: true, secret: false, ...more };
}

const PAGE = variable('page', '1');
const TOKEN = variable('token', '', { secret: true });

describe('the names an edit of an environment touches', () => {
    it.each([
        ['another value', [variable('page', '2'), TOKEN], ['page']],
        ['turned off', [variable('page', '1', { enabled: false }), TOKEN], ['page']],
        ['taken away', [TOKEN], ['page']],
        ['written', [PAGE, TOKEN, variable('host', 'a')], ['host']],
        ['renamed', [variable('size', '1'), TOKEN], ['page', 'size']],
        ['a secret typed again', [PAGE, variable('token', 'abc', { secret: true })], ['token']],
        ['a second row of a name', [PAGE, TOKEN, variable('page', '9')], ['page']],
    ])('names the one with %s', (_, after, names) => {
        expect(editedNames([PAGE, TOKEN], after)).toEqual(names);
    });

    it('names none for the same rows in another order, nor for one marked as a secret', () => {
        expect(editedNames([PAGE, TOKEN], [TOKEN, PAGE])).toEqual([]);
        expect(editedNames([PAGE], [variable('page', '1', { secret: true })])).toEqual([]);
    });
});
