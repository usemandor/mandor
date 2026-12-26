import { FormatInputError, ImportOtherAppError } from '@mandor/interop-core';
import { FormatVersionError } from '@mandor/schema';
import { PickTooLargeError, WorkspaceGoneError } from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import {
    faultOf,
    problemOf,
    problemOfLanding,
    problemOfRefused,
} from '../../src/import/problem-of.js';

function systemError(code: string): Error {
    return Object.assign(new Error(`${code}: open 'C:\\Users\\ana\\api.json'`), { code });
}

describe('why a document did not get in', () => {
    it.each([
        ['EBUSY', 'locked'],
        ['EPERM', 'locked'],
        ['EACCES', 'locked'],
        ['ENOENT', 'missing'],
        ['ENOSPC', 'no-room'],
    ])('tells %s of the system as %s', (code, told) => {
        expect(problemOf(systemError(code))).toEqual({ code: told });
    });

    it('names a fault of no table by its code, and copies none of its message', () => {
        expect(problemOf(systemError('EISDIR'))).toEqual({ code: 'failed', detail: 'EISDIR' });
        expect(problemOf(new TypeError('token=abc'))).toEqual({
            code: 'failed',
            detail: 'TypeError',
        });
        expect(problemOf('broke')).toEqual({ code: 'failed', detail: 'Error' });
    });

    it('keeps the refusal of each class', () => {
        expect(problemOf(new ImportOtherAppError('async', 'sync'))).toEqual({
            code: 'other-app',
            app: 'async',
        });
        expect(
            problemOf(new FormatVersionError(3, 2, 'workspace-file'), { format: 'Mandor' }),
        ).toEqual({ code: 'newer', format: 'Mandor' });
        expect(problemOf(new PickTooLargeError('a.har', 1024))).toEqual({
            code: 'too-big',
            limit: 1024,
        });
        expect(problemOf(new WorkspaceGoneError('shop'))).toEqual({ code: 'workspace-gone' });
    });

    it('says the first problem of the format without the places it points at', () => {
        const refusal = new FormatInputError([
            'C:\\Users\\ana\\api\\get.bru: no method, see /item/0/request and requests/a.bru',
            'another',
        ]);

        expect(problemOf(refusal, { format: 'Bruno' })).toEqual({
            code: 'refused',
            format: 'Bruno',
            detail: 'get.bru: no method, see request and a.bru',
        });
    });

    it('leaves words with a slash that name no place', () => {
        const refusal = new FormatInputError(['no openapi/swagger field, not application/json']);

        expect(problemOf(refusal)).toMatchObject({
            detail: 'no openapi/swagger field, not application/json',
        });
    });

    it('logs where a fault nobody expected was thrown, never what it said', () => {
        const fault = faultOf(new TypeError('token=abc'));

        expect(fault).toContain('TypeError\n');
        expect(fault).toContain('problem-of.test');
        expect(fault).not.toContain('token=abc');
        expect(faultOf(systemError('ENOENT'))).toBeUndefined();
    });

    it('does not blame the file it came from for what is missing where it lands', () => {
        const problem = problemOfLanding(systemError('ENOENT'));

        expect(problem).toEqual({ code: 'failed', detail: 'ENOENT' });
        expect(faultOf(systemError('ENOENT'), problem)).toContain('Error\n');
        expect(problemOfLanding(systemError('EBUSY'))).toEqual({ code: 'locked' });
        expect(problemOfLanding(new WorkspaceGoneError('shop'))).toEqual({
            code: 'workspace-gone',
        });
    });
});

describe('why an entry of a document could not be written', () => {
    const entry = { place: 'item', route: 'api/one', ok: false } as const;

    it('goes by the code of the system, or else by the name of what was thrown', () => {
        expect(problemOfRefused({ ...entry, code: 'EBUSY' })).toEqual({ code: 'locked' });
        expect(problemOfRefused({ ...entry, code: 'ENOENT' })).toEqual({
            code: 'failed',
            detail: 'ENOENT',
        });
        expect(problemOfRefused({ ...entry, reason: 'TypeError: token=abc' })).toEqual({
            code: 'failed',
            detail: 'TypeError',
        });
    });
});
