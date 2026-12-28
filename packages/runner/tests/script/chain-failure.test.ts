import { describe, expect, it } from 'vitest';

import { failure } from '@mandor/ipc';

import { chainFailure } from '../../src/script/chain-failure.js';

describe('the failure a chain of scripts ends with', () => {
    it.each([
        ['a level and a name', { level: 'folder', name: 'Orders' }, 'folder Orders: boom'],
        ['a level alone', { level: 'folder' }, 'folder: boom'],
        ['a name alone', { name: 'Orders' }, 'Orders: boom'],
        ['no script at all', {}, 'boom'],
        [
            'the line it stopped at',
            { level: 'request', name: 'Echo', line: 3 },
            'request Echo, line 3: boom',
        ],
        ['a line with no name', { line: 3 }, 'line 3: boom'],
    ])(
        'names the script that ended the chain, as far as it is known: %s',
        (_known, where, message) => {
            expect(chainFailure({ errorName: 'Error', message: 'boom', ...where }, {})).toEqual(
                failure('script-failed', message),
            );
        },
    );

    /** A send and an open end a cancel each with their own code: the caller hands it. */
    it.each([
        ['a send', 'request-aborted'],
        ['an open', 'ws-open-cancelled'],
    ] as const)('ends %s as its own cancel when the person cancelled', (_what, code) => {
        expect(
            chainFailure(
                { errorName: 'Cancelled', message: 'The run was cancelled' },
                { Cancelled: code },
            ),
        ).toEqual(failure(code, 'The run was cancelled'));
    });

    it('fails as a script that failed for an end the caller gave no code', () => {
        expect(
            chainFailure(
                { errorName: 'Timeout', message: 'The scripts ran too long', level: 'request' },
                { Cancelled: 'request-aborted' },
            ),
        ).toEqual(failure('script-failed', 'request: The scripts ran too long'));
    });
});
