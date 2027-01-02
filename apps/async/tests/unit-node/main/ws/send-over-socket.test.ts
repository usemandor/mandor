import { tmpdir } from 'node:os';

import { closeRepo, openRepo } from '@mandor/host/testing';
import type { OpenedSocket } from '@mandor/runner';
import { describe, expect, it } from 'vitest';

import { sendOverSocket } from '../../../../src/main/ws/send-over-socket.js';
import type { SocketManager } from '../../../../src/main/ws/socket-manager.js';
import { idleCalls } from './support/idle-calls.js';

function deps(sent: unknown[]) {
    const manager: SocketManager = {
        close: () => Promise.resolve(),
        disposeAll: () => undefined,
        open: () => Promise.resolve(),
        retryNow: () => Promise.resolve(),
        checkLines: () => undefined,
        send: (request) => {
            sent.push(request);

            return Promise.resolve();
        },
        startOperation: () => Promise.resolve(undefined),
        subscribe: () => Promise.resolve(),
        unsubscribe: () => Promise.resolve(),
        rememberSubscription: () => undefined,
        acknowledge: () => Promise.resolve({ confirmed: true }),
        calls: idleCalls(),
        stopOperation: () => Promise.resolve(),
    };

    return {
        manager,
        opened: new Map<string, OpenedSocket>(),
        readSecret: () => Promise.resolve(null),
        scriptVariables: undefined,
    };
}

describe('sending one frame over a socket main holds', () => {
    it('refuses a request off the contract and sends nothing', async () => {
        const sent: unknown[] = [];

        await expect(sendOverSocket(deps(sent), {})).resolves.toMatchObject({
            ok: false,
            error: { code: 'bad-request' },
        });
        expect(sent).toEqual([]);
    });

    it('refuses a publish that names no topic, and sends nothing', async () => {
        const sent: unknown[] = [];
        const wired = deps(sent);

        wired.opened.set('broker', {
            environmentId: null,
            transport: 'mqtt',
            workspaceId: 'ws',
            scripts: undefined,
            secretsOff: null,
            place: { root: '', repo: 'demo', readSecret: () => Promise.resolve(null) },
        });
        openRepo(tmpdir());

        await expect(
            sendOverSocket(wired, {
                connectionId: 'broker',
                workspaceId: 'ws',
                template: '{}',
                origin: null,
                itemPath: null,
                delivery: { qos: 0, retain: false },
            }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'mqtt-topic' } });
        expect(sent).toEqual([]);

        closeRepo();
    });

    it('refuses a STOMP message that names no destination, and sends nothing', async () => {
        const sent: unknown[] = [];
        const wired = deps(sent);

        wired.opened.set('broker', {
            environmentId: null,
            transport: 'stomp',
            workspaceId: 'ws',
            scripts: undefined,
            secretsOff: null,
            place: { root: '', repo: 'demo', readSecret: () => Promise.resolve(null) },
        });
        openRepo(tmpdir());

        await expect(
            sendOverSocket(wired, {
                connectionId: 'broker',
                workspaceId: 'ws',
                template: '{}',
                origin: null,
                itemPath: null,
                delivery: { receipt: true },
            }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'stomp-destination' } });
        expect(sent).toEqual([]);

        closeRepo();
    });
});
