import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { heartbeatText, negotiateBeats, startStompBeats } from '../../src/stomp/stomp-heartbeat.js';

function line() {
    const beats: string[] = [];
    const heard = { bytes: 0 };

    return {
        beats,
        heard,
        write: (bytes: Uint8Array) => beats.push(Buffer.from(bytes).toString()),
        received: () => heard.bytes,
    };
}

describe('the pace of the beats', () => {
    it('is written as the heart-beat header', () => {
        expect(heartbeatText({ sendMs: 1, receiveMs: 2 })).toBe('1,2');
    });

    it.each([
        ['10,20', '30,40', { sendMs: 40, receiveMs: 30 }],
        ['50,60', '30,40', { sendMs: 50, receiveMs: 60 }],
        ['0,20', '30,40', { sendMs: 0, receiveMs: 30 }],
        ['10,20', '0,40', { sendMs: 40, receiveMs: 0 }],
        ['10,0', '30,0', { sendMs: 0, receiveMs: 0 }],
        ['10,20', undefined, { sendMs: 0, receiveMs: 0 }],
        ['10,20', 'fast', { sendMs: 0, receiveMs: 0 }],
        ['10,20', '30,99999999999', { sendMs: 2 ** 31 - 1, receiveMs: 30 }],
    ])('offered %s and answered %s', (offered, answered, agreed) => {
        expect(negotiateBeats(offered, answered)).toEqual(agreed);
    });
});

describe('keeping the beats', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('writes a line feed at its pace until it is stopped', () => {
        const wire = line();
        const stop = startStompBeats(wire, { sendMs: 100, receiveMs: 0 }, () => undefined);

        vi.advanceTimersByTime(250);
        stop();
        vi.advanceTimersByTime(500);

        expect(wire.beats).toEqual(['\n', '\n']);
    });

    it('gives the server a second interval before taking it for lost, once', () => {
        const wire = line();
        const silent = vi.fn();

        startStompBeats(wire, { sendMs: 0, receiveMs: 100 }, silent);
        vi.advanceTimersByTime(199);

        expect(silent).not.toHaveBeenCalled();

        vi.advanceTimersByTime(500);

        expect(silent).toHaveBeenCalledTimes(1);
        expect(wire.beats).toEqual([]);
    });

    it('counts any byte that arrives as life', () => {
        const wire = line();
        const silent = vi.fn();
        const stop = startStompBeats(wire, { sendMs: 0, receiveMs: 100 }, silent);

        for (let turn = 0; turn < 10; turn += 1) {
            wire.heard.bytes += 1;
            vi.advanceTimersByTime(100);
        }

        stop();

        expect(silent).not.toHaveBeenCalled();
    });
});
