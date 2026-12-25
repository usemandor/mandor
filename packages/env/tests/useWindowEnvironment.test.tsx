import { createEnvironment } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { envStore } from '../src/env-store.js';
import type { EnvSlice } from '../src/env.slice.js';
import { useWindowEnvironment } from '../src/hooks/useWindowEnvironment.js';

const local = createEnvironment({ id: 'local', name: 'Local' });
const staging = createEnvironment({ id: 'staging', name: 'Staging' });
const OPTIONS = [local, staging];

function ruling() {
    const { result } = renderHook(() => useWindowEnvironment(OPTIONS));

    return () => result.current?.id;
}

function change(state: Partial<EnvSlice>): void {
    act(() => {
        envStore.setState(state);
    });
}

afterEach(() => {
    cleanup();
    envStore.getState().reset();
    shellStore.getState().reset();
});

describe('the environment that rules the window', () => {
    it('is the one chosen, else the default of the workspace, else none', () => {
        shellStore.setState({ activeWorkspaceId: 'acme' });
        envStore.setState({ environments: OPTIONS });

        const read = ruling();

        expect(read()).toBeUndefined();

        change({ defaultEnvironmentIds: { acme: staging.id } });

        expect(read()).toBe(staging.id);

        change({ activeEnvironmentIds: { acme: local.id } });

        expect(read()).toBe(local.id);
    });

    it('is none with no workspace on screen', () => {
        envStore.setState({ activeEnvironmentIds: { acme: local.id }, environments: OPTIONS });

        expect(ruling()()).toBeUndefined();
    });
});
