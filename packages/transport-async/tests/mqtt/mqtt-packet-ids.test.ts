import { describe, expect, it, vi } from 'vitest';

import { MqttPacketIds } from '../../src/mqtt/mqtt-packet-ids.js';

/** Ids that start where the draw says, out of the 65 535 there are. */
function startingAt(draw: number): MqttPacketIds {
    const random = vi.spyOn(Math, 'random').mockReturnValue(draw / 65_535);
    const ids = new MqttPacketIds();

    random.mockRestore();

    return ids;
}

describe('the packet ids of a session', () => {
    it('goes round after the last one, skipping zero', () => {
        const ids = startingAt(65_534);

        expect([ids.allocate(), ids.allocate(), ids.getLastAllocated()]).toEqual([65_535, 1, 1]);
    });

    it('skips the ids the broker still holds, until they are released or forgotten', () => {
        const released = startingAt(0);
        const forgotten = startingAt(0);

        released.hold(1);
        released.release(1);
        forgotten.hold(1);

        expect(released.allocate()).toBe(1);
        expect(forgotten.allocate()).toBe(2);
        forgotten.hold(3);
        forgotten.forget();
        expect(forgotten.allocate()).toBe(3);
    });

    it('keeps what it holds through what the library does at each CONNACK', () => {
        const ids = startingAt(0);

        ids.hold(1);
        ids.clear();
        ids.deallocate();

        expect(ids.register()).toBe(true);
        expect(ids.allocate()).toBe(2);
    });

    it('still hands one out when every id is held', () => {
        const ids = startingAt(0);

        for (let id = 1; id <= 65_535; id += 1) {
            ids.hold(id);
        }

        expect(ids.allocate()).toBe(1);
    });
});
