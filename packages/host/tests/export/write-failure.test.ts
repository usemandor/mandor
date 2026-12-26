import { describe, expect, it } from 'vitest';

import { writeFailure } from '../../src/export/write-failure.js';

function refusal(code: string): Error {
    return Object.assign(new Error(`${code}: open '/home/someone/private/api.yaml'`), { code });
}

describe('the answer of an export that could not be written', () => {
    it.each([
        ['EACCES', 'fs-permission'],
        ['EPERM', 'fs-permission'],
        ['EROFS', 'fs-permission'],
        ['ENOSPC', 'fs-full'],
        ['EDQUOT', 'fs-full'],
        ['ENOENT', 'fs-write'],
    ])('names %s as %s, without the path it refused', (errno, code) => {
        expect(writeFailure(refusal(errno))).toEqual({
            ok: false,
            error: { code, message: errno },
        });
    });

    it.each([new TypeError('a secret path'), 'thrown as text', null])(
        'names anything else as a failed write: %s',
        (error) => {
            const answer = writeFailure(error);

            expect(answer.error.code).toBe('fs-write');
            expect(answer.error.message).not.toContain('secret');
        },
    );
});
