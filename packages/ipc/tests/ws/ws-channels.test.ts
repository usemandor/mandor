import { describe, expect, it } from 'vitest';

import { CHANNELS } from '../../src/channel/channels.js';
import { WS_CHANNELS } from '../../src/ws/ws-channels.js';

describe('the channels of the sockets', () => {
    it('are part of the bridge, each under the ws prefix', () => {
        expect(CHANNELS).toMatchObject(WS_CHANNELS);
        expect(Object.values(WS_CHANNELS).filter((name) => !name.startsWith('ws:'))).toEqual([]);
        expect(WS_CHANNELS.wsAcknowledge).toBe('ws:acknowledge');
    });
});
