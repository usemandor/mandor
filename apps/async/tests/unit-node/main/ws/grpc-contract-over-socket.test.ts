import { GrpcSendError } from '@mandor/runner';
import { describe, expect, it } from 'vitest';

import { readContractOverSocket } from '../../../../src/main/ws/grpc-contract-over-socket.js';

import { callDeps, repo, useCallRepo } from './support/call-deps.js';

const ASKED = { connectionId: 'service', workspaceId: 'payments' };

useCallRepo();

describe('reading the contract of a connection (readContractOverSocket)', () => {
    it('reads a definition off the workspace, whatever the connection is doing', async () => {
        const { deps, calls, contracts } = callDeps();

        await expect(
            readContractOverSocket(deps, { ...ASKED, definition: 'echo' }),
        ).resolves.toMatchObject({
            ok: true,
            value: { services: [{ name: 't.Echo' }], missing: [] },
        });
        expect(calls.channel).not.toHaveBeenCalled();
        expect(contracts.read).toHaveBeenCalledWith(
            { root: repo.root, workspaceId: 'payments', definition: 'echo' },
            undefined,
        );
    });

    it('asks the server of an open connection when no definition is named', async () => {
        const { deps, calls, contracts } = callDeps();

        await expect(readContractOverSocket(deps, ASKED)).resolves.toMatchObject({
            ok: false,
            error: { code: 'bad-request' },
        });
        expect(calls.channel).toHaveBeenCalledWith('service');
        expect(contracts.read).not.toHaveBeenCalled();
    });

    it('asks for no channel of a connection that is not open, and says why it cannot', async () => {
        const { deps, calls, contracts } = callDeps();

        deps.opened.clear();
        contracts.read.mockRejectedValue(
            new GrpcSendError('request-unreachable', 'the connection is not open'),
        );

        await expect(readContractOverSocket(deps, ASKED)).resolves.toMatchObject({
            ok: false,
            error: { code: 'request-unreachable' },
        });
        expect(calls.channel).not.toHaveBeenCalled();
    });

    it('tells a failure nothing else explains as one of reflection', async () => {
        const { deps, contracts } = callDeps();

        contracts.read.mockRejectedValue(new Error('the stream broke'));

        await expect(
            readContractOverSocket(deps, { ...ASKED, definition: 'echo' }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'grpc-reflection' } });
    });

    it('refuses what is not the contract of its channel, reading nothing', async () => {
        const { deps, contracts } = callDeps();

        await expect(
            readContractOverSocket(deps, { connectionId: 'service' }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'bad-request' } });
        expect(contracts.read).not.toHaveBeenCalled();
    });
});
