import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { openGrpcChannel } from '@mandor/grpc';
import { writeGrpcDefinition } from '@mandor/store-fs';
import { afterEach, describe, expect, it } from 'vitest';

import { createChannelContracts } from '../../src/grpc/channel-contracts.js';
import { methodNamed } from '../../src/grpc/grpc-method-of.js';
import { startReflectionServer } from '../../../grpc/tests/support/reflection-server.js';
import { PROTO } from './support/grpc-server.js';

const roots: string[] = [];

async function workspaceWithDefinition(): Promise<{ root: string; definition: string }> {
    const root = await mkdtemp(join(tmpdir(), 'mandor-channel-contracts-'));

    roots.push(root);

    const definition = await writeGrpcDefinition(root, 'w', {
        name: 'Echo',
        files: [{ path: 'echo.proto', text: PROTO }],
    });

    return { root, definition: definition.id };
}

describe('the contracts of gRPC connections', () => {
    afterEach(async () => {
        for (const root of roots.splice(0)) {
            await rm(root, { force: true, maxRetries: 10, recursive: true });
        }
    });

    it('reads a definition off the disk with no connection open', async () => {
        const { root, definition } = await workspaceWithDefinition();
        const place = { root, workspaceId: 'w', definition };
        const { contract } = await createChannelContracts().of(place, undefined);

        expect(methodNamed(contract, 't.Echo/Join').kind).toBe('client');
    });

    it('asks nothing of a server without an open channel', async () => {
        const place = { root: '', workspaceId: 'w', definition: undefined };

        await expect(createChannelContracts().of(place, undefined)).rejects.toThrow(
            'the connection is not open',
        );
    });

    it('says which method a contract does not have', async () => {
        const { root, definition } = await workspaceWithDefinition();
        const place = { root, workspaceId: 'w', definition };
        const { contract } = await createChannelContracts().read(place, undefined);

        expect(() => methodNamed(contract, 't.Echo/Nope')).toThrow('no method t.Echo/Nope');
    });

    it('asks a server once by channel, and again when it is read again', async () => {
        const server = await startReflectionServer();
        const channel = await openGrpcChannel({ url: server.url }, () => undefined);
        const contracts = createChannelContracts();
        const place = { root: '', workspaceId: 'w', definition: undefined };

        try {
            const first = await contracts.of(place, channel);
            const questions = server.asked.length;

            expect(await contracts.of(place, channel)).toBe(first);
            expect(server.asked).toHaveLength(questions);
            expect(await contracts.read(place, channel)).not.toBe(first);
            expect(server.asked.length).toBeGreaterThan(questions);
        } finally {
            await channel.close();
            server.stop();
        }
    });
});
