import { createFakeBridge } from '@mandor/ipc/testing';
import { shellStore } from '@mandor/shell';
import { afterEach, describe, expect, it } from 'vitest';

import { createEnvStore } from '../src/env-store.js';

afterEach(() => {
    shellStore.getState().reset();
});

describe('reading a workspace the window has left (env-store)', () => {
    /** A write of the workspace left behind reads it again, last of all. */
    it('leaves the open workspace alone when another is read again after it', async () => {
        const store = createEnvStore(createFakeBridge());

        shellStore.setState({ activeWorkspaceId: 'opened' });

        const opened = store.getState().load('opened');
        const left = store.getState().load('left');

        await Promise.all([opened, left]);

        expect(store.getState().readWorkspaceId).toBe('opened');
    });
});
