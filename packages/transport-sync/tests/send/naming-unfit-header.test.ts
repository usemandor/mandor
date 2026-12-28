import { describe, expect, it } from 'vitest';

import { namingUnfitHeader } from '../../src/send/naming-unfit-header.js';
import { sendRequest } from '../../src/send/send-request.js';
import { SyncSendError } from '../../src/send/sync-send-error.js';
import { request } from '../support/cookie-fixtures.js';

const INVALID = new SyncSendError('invalid', 'invalid x-n header');

function words(headers: [string, string][]): string {
    return namingUnfitHeader(INVALID, headers).message;
}

describe('a header HTTP does not carry', () => {
    it('is named with the character that does not fit, and nothing else of its value', () => {
        expect(
            words([
                ['Accept', '*/*'],
                ['X-N', 'año €5'],
            ]),
        ).toBe('header X-N holds "€" (U+20AC), which HTTP does not carry');
        expect(words([['X-N', 'a\nb']])).toBe('header X-N holds U+000A, which HTTP does not carry');
        expect(words([['X N', 'b']])).toBe(
            'header name "X N" holds U+0020, which HTTP does not carry',
        );
    });

    it('leaves alone an error no header explains, and one of another reason', () => {
        const closed = new SyncSendError('closed', 'other side closed');

        expect(namingUnfitHeader(INVALID, [['X-N', 'año']])).toBe(INVALID);
        expect(namingUnfitHeader(closed, [['X-N', '€']])).toBe(closed);
    });

    it('is what a send that cannot write it fails with', async () => {
        const sent = sendRequest(
            request('http://127.0.0.1:9/', { headers: [['X-N', 'año €']] }),
            new AbortController().signal,
        );

        await expect(sent).rejects.toMatchObject({
            reason: 'invalid',
            message: 'header X-N holds "€" (U+20AC), which HTTP does not carry',
        });
    });
});
