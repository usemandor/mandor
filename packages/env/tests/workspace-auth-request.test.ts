import { describe, expect, it, vi } from 'vitest';

import {
    onWorkspaceAuthRequested,
    requestWorkspaceAuth,
} from '../src/lib/workspace-auth-request.js';

describe('asking for the auth of the open workspace (workspace-auth-request)', () => {
    it('reaches who listens, until they stop listening', () => {
        const heard = vi.fn();
        const stop = onWorkspaceAuthRequested(heard);

        requestWorkspaceAuth();
        stop();
        requestWorkspaceAuth();

        expect(heard).toHaveBeenCalledTimes(1);
    });
});
