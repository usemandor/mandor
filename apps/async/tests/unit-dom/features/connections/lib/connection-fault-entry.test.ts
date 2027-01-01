import { describe, expect, it } from 'vitest';

import { connectionFaultEntry } from '../../../../../src/renderer/features/connections/lib/connection-fault-entry.js';

describe('the timeline entry a retry writes', () => {
    it('carries the code of why its attempt could not open, and the moment', () => {
        const entry = connectionFaultEntry({ reason: 'tls', at: 1_000 });

        expect(entry).toEqual({
            at: 1_000,
            bytes: 0,
            detail: { at: 1_000, code: 'ws-open-tls' },
            kind: 'connection-fault',
        });
    });

    /** The first retry follows a socket that was open: nothing failed to open, the line went. */
    it('names the drop of a live socket apart from a failure to open', () => {
        expect(connectionFaultEntry({ reason: undefined, at: 1_000 }).detail).toEqual({
            at: 1_000,
            code: 'ws-connection-lost',
        });
    });

    describe('the close of a GraphQL socket', () => {
        it('explains a code the server closed with, even when the attempt never opened', () => {
            const entry = connectionFaultEntry({
                reason: 'unknown',
                at: 1_000,
                closure: { code: 4401, reason: 'Unauthorized' },
            });

            expect(entry.detail).toEqual({
                at: 1_000,
                code: 'graphql-closed-unauthorized',
                message: '4401 Unauthorized',
            });
        });

        it('keeps the number and the words of a code it has no text for, on a live socket that dropped', () => {
            const entry = connectionFaultEntry({
                reason: undefined,
                at: 1_000,
                closure: { code: 4999, reason: 'maintenance' },
            });

            expect(entry.detail).toEqual({
                at: 1_000,
                code: 'ws-connection-lost',
                message: '4999 maintenance',
            });
        });

        /** A dial that failed says why it failed; the code of a socket that never spoke adds nothing. */
        it('leaves the failure to open as it was when the code is not one it explains', () => {
            const entry = connectionFaultEntry({
                reason: 'refused',
                at: 1_000,
                closure: { code: 1006, reason: '' },
            });

            expect(entry.detail).toEqual({ at: 1_000, code: 'ws-open-unreachable' });
        });
    });

    it('names what the connection expected when another thing answered', () => {
        const entry = connectionFaultEntry({ reason: 'foreign', at: 1_000, transport: 'mqtt' });

        expect(entry.detail).toEqual({ at: 1_000, code: 'mqtt-open-foreign' });
    });

    it('stamps now when no moment is given', () => {
        const before = Date.now();
        const entry = connectionFaultEntry({ reason: 'refused' });
        const after = Date.now();

        expect(entry.at).toBeGreaterThanOrEqual(before);
        expect(entry.at).toBeLessThanOrEqual(after);
    });
});
