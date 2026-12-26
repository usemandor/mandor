import { envStore } from '@mandor/env';
import { shellStore } from '@mandor/shell';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useConnectionEnvironmentId } from '../../../../../src/renderer/features/connections/hooks/useConnectionEnvironmentId.js';
import { fakeConnection } from '../support/fake-connections.js';

const CONNECTION = fakeConnection('alpha', 'Gateway');

beforeEach(() => {
    envStore.getState().reset();
    shellStore.getState().reset();
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
    envStore.setState({ activeEnvironmentIds: { events: 'dev' } });
});

afterEach(() => {
    cleanup();
    envStore.getState().reset();
    shellStore.getState().reset();
});

describe('the environment a component reads for a connection', () => {
    it('follows the window while the connection pinned none', () => {
        const { result } = renderHook(() => useConnectionEnvironmentId(CONNECTION));

        expect(result.current).toBe('dev');

        act(() => {
            envStore.setState({ activeEnvironmentIds: { events: 'prod' } });
        });

        expect(result.current).toBe('prod');
    });

    it('is the one of the window while there is no connection on screen', () => {
        const { result } = renderHook(() => useConnectionEnvironmentId(undefined));

        expect(result.current).toBe('dev');
    });

    it('is none while the window is on no workspace', () => {
        shellStore.setState({ activeWorkspaceId: null });

        const { result } = renderHook(() => useConnectionEnvironmentId(CONNECTION));

        expect(result.current).toBeNull();
    });
});
