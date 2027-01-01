import { StompCommandError } from '@mandor/transport-async';
import { describe, expect, it, vi } from 'vitest';

import { acknowledgeOverSocket } from '../../../../src/main/ws/acknowledge-over-socket.js';

const ask = { connectionId: 'broker', messageId: 'm-1', subscription: 1, refuse: true };

describe('answering a broker for a message', () => {
    it('asks the port with the message and what is said of it', async () => {
        const acknowledge = vi.fn(() => Promise.resolve({ confirmed: true }));

        await expect(acknowledgeOverSocket({ acknowledge }, ask)).resolves.toEqual({
            ok: true,
            value: { confirmed: true },
        });
        expect(acknowledge).toHaveBeenCalledWith(ask);
    });

    it('says an answer that got no receipt was not confirmed', async () => {
        const acknowledge = () => Promise.resolve({ confirmed: false });

        await expect(acknowledgeOverSocket({ acknowledge }, ask)).resolves.toEqual({
            ok: true,
            value: { confirmed: false },
        });
    });

    it('says so when the broker does not take the answer', async () => {
        const refused = () =>
            Promise.reject(new StompCommandError('refused', 'unknown message id'));

        await expect(acknowledgeOverSocket({ acknowledge: refused }, ask)).resolves.toMatchObject({
            ok: false,
            error: { code: 'stomp-ack-failed' },
        });
    });

    it.each([
        ['invalid', 'stomp-ack-unsent'],
        ['unsupported', 'stomp-ack-unsent'],
        ['connection-lost', 'ws-connection-lost'],
    ] as const)('does not blame the broker for an answer that is %s', async (reason, code) => {
        const failed = () => Promise.reject(new StompCommandError(reason, 'no'));

        await expect(acknowledgeOverSocket({ acknowledge: failed }, ask)).resolves.toMatchObject({
            error: { code },
        });
    });

    it('refuses a request that is not one, and asks nothing', async () => {
        const acknowledge = vi.fn(() => Promise.resolve({ confirmed: true }));

        await expect(
            acknowledgeOverSocket({ acknowledge }, { connectionId: 'broker' }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'bad-request' } });
        expect(acknowledge).not.toHaveBeenCalled();
    });
});
