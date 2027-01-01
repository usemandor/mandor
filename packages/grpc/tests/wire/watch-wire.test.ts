// isolation-policy: asks whether anyone is subscribed, which the calls of other files change.
import { hasSubscribers } from 'node:diagnostics_channel';

import { describe, expect, it } from 'vitest';

import { inflateFrame } from '../../src/wire/inflate-frame.js';
import { watchWire } from '../../src/wire/watch-wire.js';
import { WireRecord } from '../../src/wire/wire-record.js';

describe('watching the wire', () => {
    it('stops watching when opening the call fails', () => {
        const failing = () =>
            watchWire(new WireRecord(10), () => {
                throw new Error('no client');
            });

        expect(failing).toThrow('no client');
        expect(hasSubscribers('net.client.socket')).toBe(false);
    });
});

describe('an encoding the server names', () => {
    it('is unknown even when every object has something by that name', () => {
        const frame = { compressed: true, bytes: Buffer.from('x') };

        expect(() => inflateFrame(frame, 'constructor', 10)).toThrow('which is not known');
    });
});
