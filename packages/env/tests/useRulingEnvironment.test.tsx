import { success } from '@mandor/ipc';
import { bridge, shellStore } from '@mandor/shell';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { envStore } from '../src/env-store.js';
import { useRulingEnvironment } from '../src/hooks/useRulingEnvironment.js';

const DEV = { id: 'dev', name: 'dev', variables: [] };
const HOST = { name: 'host', value: 'a', enabled: true, secret: false };

beforeEach(() => {
    envStore.getState().reset();
    shellStore.getState().reset();
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('the environment in force for a workspace', () => {
    it('is the one chosen for it, else its default', () => {
        envStore.setState({
            environments: [DEV, { ...DEV, id: 'qa', name: 'qa' }],
            activeEnvironmentIds: { payments: 'qa' },
            defaultEnvironmentIds: { orders: 'dev' },
        });

        const chosen = renderHook(() => useRulingEnvironment('payments'));
        const preset = renderHook(() => useRulingEnvironment('orders'));

        expect(chosen.result.current.environment?.name).toBe('qa');
        expect(preset.result.current.environmentId).toBe('dev');
    });

    it('takes what a field declares', async () => {
        const update = vi.spyOn(bridge.environment, 'update').mockResolvedValue(success(DEV));

        envStore.setState({ environments: [DEV], activeEnvironmentIds: { payments: 'dev' } });

        const { result } = renderHook(() => useRulingEnvironment('payments'));

        await act(async () => {
            result.current.declare([HOST]);
            await Promise.resolve();
        });

        expect(update).toHaveBeenCalledWith({
            workspaceId: 'payments',
            environmentId: 'dev',
            changes: { variables: [HOST] },
        });
    });

    it.each([
        ['no workspace', null],
        ['a workspace with no environment in force', 'payments'],
    ])('writes nothing with %s', (_case, workspaceId) => {
        const update = vi.spyOn(bridge.environment, 'update');
        const { result } = renderHook(() => useRulingEnvironment(workspaceId));

        result.current.declare([HOST]);

        expect(result.current.environment).toBeUndefined();
        expect(update).not.toHaveBeenCalled();
    });
});
