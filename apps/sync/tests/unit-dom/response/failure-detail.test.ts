import { describe, expect, it } from 'vitest';

import { failureDetail } from '../../../src/renderer/response/lib/failure-detail.js';

describe('what goes under the words of a failed send', () => {
    it('is what the transport said', () => {
        expect(failureDetail('request-unreachable', 'connect ECONNREFUSED 127.0.0.1:1')).toBe(
            'connect ECONNREFUSED 127.0.0.1:1',
        );
    });

    it('is nothing when the transport said nothing', () => {
        expect(failureDetail('request-timeout', undefined)).toBe('');
    });

    it.each(['request-no-url', 'request-url'])(
        'is nothing when the words say it all: %s',
        (code) => {
            expect(failureDetail(code, 'the url is not an absolute url')).toBe('');
        },
    );
});
