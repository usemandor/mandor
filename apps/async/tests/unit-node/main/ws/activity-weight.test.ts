import { ACTIVITY_WINDOW_BYTES, CHANNELS } from '@mandor/ipc';
import { spyIpc } from '@mandor/host/testing';
import { MIB_BYTES } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { registerActivityWeight } from '../../../../src/main/ws/activity-weight.js';

describe('the weight of activity the window keeps', () => {
    it('is what the settings start at until the window says another', async () => {
        const ipc = spyIpc();
        const weight = registerActivityWeight(ipc);

        expect(weight.bytes()).toBe(ACTIVITY_WINDOW_BYTES);

        await ipc.call(CHANNELS.wsActivityConfigure, { maxMb: 25 });

        expect(weight.bytes()).toBe(25 * MIB_BYTES);
    });

    it('refuses what is not a weight the settings offer, and keeps the one it had', async () => {
        const ipc = spyIpc();
        const weight = registerActivityWeight(ipc);

        await expect(ipc.call(CHANNELS.wsActivityConfigure, { maxMb: 0 })).resolves.toMatchObject({
            ok: false,
        });
        await expect(ipc.call(CHANNELS.wsActivityConfigure, { maxMb: 51 })).resolves.toMatchObject({
            ok: false,
        });
        expect(weight.bytes()).toBe(ACTIVITY_WINDOW_BYTES);
    });

    it('leaves no channel behind', () => {
        const ipc = spyIpc();

        registerActivityWeight(ipc).remove();

        expect(ipc.registered()).toEqual([]);
    });
});
