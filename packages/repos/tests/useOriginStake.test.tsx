import { failure, success } from '@mandor/ipc';
import { createOrigin, type Origin } from '@mandor/schema';
import { bridge } from '@mandor/shell';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useOriginStake } from '../src/hooks/useOriginStake.js';

const TEAM = createOrigin({ id: 'team', name: 'Team', url: 'https://github.com/team/api.git' });

function held(origin: Origin | null) {
    return renderHook(({ asked }) => useOriginStake(asked), { initialProps: { asked: origin } });
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('what a question about an origin counts', () => {
    it('is nothing while there is no origin to ask about', () => {
        const pending = vi.spyOn(bridge.changes, 'pending');

        expect(held(null).result.current).toBeNull();
        expect(pending).not.toHaveBeenCalled();
    });

    it('reads the origin again each time it is asked about', async () => {
        const pending = vi
            .spyOn(bridge.changes, 'pending')
            .mockResolvedValue(success({ pending: 2, workspaces: 1 }));
        const hook = held(TEAM);

        await waitFor(() => {
            expect(hook.result.current).toEqual({ pending: 2, workspaces: 1 });
        });

        hook.rerender({ asked: null });
        hook.rerender({ asked: TEAM });

        await waitFor(() => {
            expect(pending).toHaveBeenCalledTimes(2);
        });
    });

    it('counts nothing for an origin that cannot be read', async () => {
        vi.spyOn(bridge.changes, 'pending').mockResolvedValue(failure('unknown', 'gone'));

        const hook = held(TEAM);

        await waitFor(() => {
            expect(hook.result.current).toEqual({ pending: null, workspaces: 0 });
        });
    });
});
