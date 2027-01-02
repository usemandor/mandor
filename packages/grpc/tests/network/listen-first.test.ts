import { Socket } from 'node:net';

import { CallCredentials, ChannelCredentials } from '@grpc/grpc-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ListenFirst } from '../../src/network/listen-first.js';
import type { Connector } from '../../src/network/wrapped-credentials.js';

const CALL = CallCredentials.createEmpty();

/** Credentials whose handshake is over as soon as it is asked for. */
class Done extends ChannelCredentials {
    readonly destroy = vi.fn();

    override _isSecure(): boolean {
        return true;
    }

    override _equals(other: ChannelCredentials): boolean {
        return other === this;
    }

    override _createSecureConnector(): Connector {
        return {
            waitForReady: () => Promise.resolve(),
            connect: (socket) => Promise.resolve({ socket, secure: true }),
            getCallCredentials: () => CALL,
            destroy: this.destroy,
        };
    }
}

function listening() {
    const inner = new Done();
    const connector = new ListenFirst(inner)._createSecureConnector({ path: 'server' }, {});
    const line = new Socket();
    const settled = vi.fn();
    const connected = connector.connect(line);

    void connected.then(settled, settled);

    return { inner, connector, line, connected, settled };
}

afterEach(() => {
    vi.useRealTimers();
});

describe('a line heard out before anything is written on it (ListenFirst)', () => {
    it('is handed over only once it has stayed up a second', async () => {
        vi.useFakeTimers();
        const { line, connected, settled } = listening();

        await vi.advanceTimersByTimeAsync(999);
        expect(settled).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);

        await expect(connected).resolves.toEqual({ socket: line, secure: true });
    });

    it('fails with what the server had against it', async () => {
        vi.useFakeTimers();
        const { line, connected } = listening();

        await vi.advanceTimersByTimeAsync(0);
        line.emit('error', new Error('certificate required'));

        await expect(connected).rejects.toThrow('certificate required');
        expect(vi.getTimerCount()).toBe(0);
    });

    it('fails when the server only hangs up', async () => {
        vi.useFakeTimers();
        const { line, connected } = listening();

        await vi.advanceTimersByTimeAsync(0);
        line.emit('close');

        await expect(connected).rejects.toThrow('Socket closed');
        expect(vi.getTimerCount()).toBe(0);
    });

    it('answers everything else as the credentials it wraps do', async () => {
        vi.useFakeTimers();
        const { inner, connector, connected } = listening();

        expect(new ListenFirst(inner)._isSecure()).toBe(true);
        expect(connector.getCallCredentials()).toBe(CALL);
        await expect(connector.waitForReady()).resolves.toBeUndefined();
        connector.destroy();
        expect(inner.destroy).toHaveBeenCalledTimes(1);

        await vi.runAllTimersAsync();
        await connected;
    });
});
