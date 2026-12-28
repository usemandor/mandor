import { envStore } from '@mandor/env';
import { success } from '@mandor/ipc';
import type { Environment, SendableItem, Variable } from '@mandor/schema';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { useGraphqlSchema } from '../../../../src/renderer/features/requests/hooks/useGraphqlSchema.js';
import { GRAPHQL_REQUEST, GRAPHQL_RESOURCE } from '../../support/graphql-schema-fixtures.js';

const REQUEST: SendableItem = {
    ...GRAPHQL_REQUEST,
    query: [{ enabled: true, key: 'team', value: '{{team}}' }],
    url: '{{host}}/graphql',
};

function variable(name: string, value: string, secret = false): Variable {
    return { enabled: true, name, secret, value };
}

function staging(variables: Variable[]): Environment {
    return { id: 'staging', name: 'Staging', variables };
}

/** The window holds these variables in the environment in force. */
function hold(...variables: Variable[]): void {
    act(() => {
        envStore.setState({
            activeEnvironmentIds: { alpha: 'staging' },
            environments: [staging(variables)],
            // As a read leaves it: what is drawn over while a write is on its way.
            onDisk: [staging(variables)],
            readWorkspaceId: 'alpha',
        });
    });
}

async function lookedAt() {
    const read = vi.spyOn(syncBridge.graphql, 'readSchema');
    const view = renderHook(() => useGraphqlSchema(GRAPHQL_RESOURCE, REQUEST, true));

    await waitFor(() => {
        expect(view.result.current.facts.loading).toBe(false);
    });

    return { read, view };
}

describe('the server a graphql request points at', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        envStore.getState().reset();
    });

    afterEach(() => {
        cleanup();
        envStore.getState().reset();
    });

    it('is read again when a variable of the url changes value', async () => {
        hold(variable('host', 'http://one.test'), variable('team', 'a'));
        const { read } = await lookedAt();

        hold(variable('host', 'http://two.test'), variable('team', 'a'));

        await waitFor(() => {
            expect(read).toHaveBeenCalledTimes(2);
        });
    });

    it('is read again when a variable of the query changes value', async () => {
        hold(variable('host', 'http://one.test'), variable('team', 'a'));
        const { read } = await lookedAt();

        hold(variable('host', 'http://one.test'), variable('team', 'b'));

        await waitFor(() => {
            expect(read).toHaveBeenCalledTimes(2);
        });
    });

    it('is not read again for a variable that neither the url nor the query names', async () => {
        hold(variable('host', 'http://one.test'), variable('other', 'a'));
        const { read } = await lookedAt();

        hold(variable('host', 'http://one.test'), variable('other', 'b'));
        await act(async () => {
            await Promise.resolve();
        });

        expect(read).toHaveBeenCalledTimes(1);
    });

    it('is read again when a secret of the url is written, and never says its value', async () => {
        hold(variable('host', '', true), variable('team', 'a'));
        vi.spyOn(window.mandor.environment, 'update').mockResolvedValue(success(staging([])));
        vi.spyOn(window.mandor.environment, 'list').mockResolvedValue(
            success([staging([variable('host', '', true), variable('team', 'a')])]),
        );
        const { read, view } = await lookedAt();

        await act(async () => {
            await envStore
                .getState()
                .setVariables('alpha', 'staging', [variable('host', 'hunter2', true)]);
        });

        await waitFor(() => {
            expect(read).toHaveBeenCalledTimes(2);
        });
        await waitFor(() => {
            expect(view.result.current.facts.loading).toBe(false);
        });
        expect(view.result.current.facts.version).not.toContain('hunter2');
    });
});
