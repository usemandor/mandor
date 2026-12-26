import { describe, expect, it } from 'vitest';

import { originStandingOf } from '../src/lib/origin-standing.js';

describe('what is said of an origin (originStandingOf)', () => {
    it('speaks of its health while its synchronization is quiet', () => {
        expect(originStandingOf('unreachable', null)).toEqual({
            key: 'statusUnreachable',
            dot: 'error',
        });
        expect(originStandingOf('reachable', null)).toEqual({
            key: 'statusReachable',
            dot: 'connected',
        });
    });

    it('speaks of its synchronization in place of the health when it has a word', () => {
        expect(originStandingOf('reachable', 'syncFailed')).toEqual({
            key: 'syncFailed',
            dot: 'error',
        });
    });
});
