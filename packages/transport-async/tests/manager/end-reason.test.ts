import { expect, it } from 'vitest';

import { endReasonOf } from '../../src/manager/end-reason.js';

it.each([
    ['the code of the server', undefined, 4403, 'rejected'],
    ['the greeting nobody answered', undefined, 4504, 'timeout'],
    ['a close that says nothing', undefined, 1006, 'closed'],
    [
        'the error it raised',
        Object.assign(new Error('no'), { code: 'ECONNREFUSED' }),
        4403,
        'refused',
    ],
] as const)('tells why an attempt ended by %s', (_name, error, code, reason) => {
    expect(endReasonOf(error, { code, reason: '' })).toBe(reason);
});
