import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sayStompGoodbye } from '../../src/stomp/stomp-farewell.js';

const FRAME = { command: 'DISCONNECT', headers: [], body: new Uint8Array() };

describe('sayStompGoodbye', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('writes DISCONNECT and hangs up though no receipt comes', async () => {
        const channel = { write: vi.fn(), close: vi.fn() };

        sayStompGoodbye(channel, { goodbye: () => FRAME });

        expect(channel.write).toHaveBeenCalledWith(FRAME);
        expect(channel.close).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(60_000);
        expect(channel.close).toHaveBeenCalledOnce();
    });
});
