import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createEnvironment } from '@mandor/schema';
import { createWorkspace, writeEnvironment, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resolveWsSubscription } from '../../src/socket/resolve-ws-subscription.js';
import { socketSubscriptionOf } from '../../src/socket/socket-subscription.js';

let root: string;

function place() {
    return { root, repo: 'local', readSecret: () => Promise.resolve('k3y') };
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-resolve-subscription-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'async' });
    await writeEnvironment(
        root,
        'payments',
        createEnvironment({
            id: 'local',
            name: 'Local',
            variables: [
                { name: 'room', value: 'kitchen', enabled: true, secret: false },
                { name: 'key', value: '', enabled: true, secret: true },
            ],
        }),
    );
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('a subscription as its broker is asked for it', () => {
    it('keeps the filter as written beside the one resolved', () => {
        const entry = { destination: 'home/{{room}}', enabled: true, mqtt: { qos: 1 as const } };

        expect(socketSubscriptionOf(entry, () => 'home/hall')).toEqual({
            written: 'home/{{room}}',
            destination: 'home/hall',
            mqtt: { qos: 1 },
        });
    });

    it('asks STOMP for its ack mode and its headers, resolved', () => {
        const headers = [{ name: 'row', key: 'selector', value: '{{room}}', enabled: true }];
        const entry = {
            destination: '/queue/a',
            enabled: true,
            stomp: { ack: 'client' as const, headers },
        };

        expect(socketSubscriptionOf(entry, (text) => text.replaceAll('{{room}}', 'hall'))).toEqual({
            written: '/queue/a',
            destination: '/queue/a',
            stomp: { ack: 'client', headers: [['selector', 'hall']] },
        });
        expect(socketSubscriptionOf({ ...entry, stomp: {} }, (text) => text).stomp).toEqual({});
    });

    it('resolves against the environment the socket opened with', async () => {
        const subscription = { destination: 'home/{{room}}/+', enabled: true };

        await expect(
            resolveWsSubscription(
                place(),
                { workspaceId: 'payments', subscription },
                { environmentId: 'local', secretsOff: null },
            ),
        ).resolves.toEqual({ written: 'home/{{room}}/+', destination: 'home/kitchen/+' });
    });

    it('leaves a secret as its name on a socket that lives with them off', async () => {
        const subscription = { destination: '{{key}}/#', enabled: true };

        await expect(
            resolveWsSubscription(
                place(),
                { workspaceId: 'payments', subscription },
                { environmentId: 'local', secretsOff: 'destination' },
            ),
        ).resolves.toMatchObject({ destination: '{{key}}/#', withheld: ['key'] });
    });
});
