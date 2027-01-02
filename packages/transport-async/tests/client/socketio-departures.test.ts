// The two ways of `socketio-departures.ts`: a socket left at once waits for nothing any more.
import { describe, expect, it, vi } from 'vitest';

import { CLOSE_ANSWER_MS } from '../../src/client/dial-options-of.js';
import { PacketTrail } from '../../src/client/packet-trail.js';
import { departuresOf } from '../../src/client/socketio-departures.js';

describe('the departures of a Socket.IO socket', () => {
    it('leaves behind what it was given, for as long as a close is waited for', () => {
        const trail = new PacketTrail();
        const settle = vi.spyOn(trail, 'settle').mockImplementation(() => undefined);
        const disconnect = vi.fn();

        departuresOf(trail, disconnect).leave();

        expect(settle).toHaveBeenCalledWith(CLOSE_ANSWER_MS, disconnect);
        expect(disconnect).not.toHaveBeenCalled();
    });

    it('disconnects at once when told to, and stops the wait', () => {
        const trail = new PacketTrail();
        const stop = vi.spyOn(trail, 'stop');
        const disconnect = vi.fn();

        departuresOf(trail, disconnect).disconnect();

        expect(stop).toHaveBeenCalledTimes(1);
        expect(disconnect).toHaveBeenCalledTimes(1);
    });
});
