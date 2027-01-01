import { describe, expect, it } from 'vitest';

import { readConnected } from '../../src/stomp/read-connected.js';
import type { StompFrame } from '../../src/stomp/stomp-frame.js';

const connect: StompFrame = {
    command: 'CONNECT',
    headers: [['heart-beat', '100,100']],
    body: new Uint8Array(),
};

function connected(...headers: [string, string][]): StompFrame {
    return { command: 'CONNECTED', headers, body: new Uint8Array() };
}

describe('what CONNECTED agrees to', () => {
    it.each(['1.1', '1.2'])('agrees the version %s and its beats', (version) => {
        const answer = connected(['version', version], ['heart-beat', '200,300']);

        expect(readConnected(connect, answer)).toEqual({
            version,
            beats: { sendMs: 300, receiveMs: 200 },
        });
    });

    it('takes a server that names no version for 1.0, which has no beats', () => {
        expect(readConnected(connect, connected(['heart-beat', '1,1']))).toEqual({
            version: '1.0',
            beats: { sendMs: 0, receiveMs: 0 },
        });
    });

    it('refuses a version nobody offered', () => {
        expect(() => readConnected(connect, connected(['version', '2.0']))).toThrow(
            'unknown version 2.0',
        );
    });
});
