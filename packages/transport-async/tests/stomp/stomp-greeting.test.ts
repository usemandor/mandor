import { describe, expect, it } from 'vitest';

import { connectFrameOf, type StompGreeting } from '../../src/stomp/stomp-greeting.js';

function headersOf(url: string, greeting: StompGreeting = {}): string[] {
    const frame = connectFrameOf(new URL(url), greeting);

    expect(frame.command).toBe('CONNECT');
    expect(frame.body).toHaveLength(0);

    return frame.headers.map(([name, value]) => `${name}:${value}`);
}

describe('the CONNECT frame', () => {
    it('offers every version, names the host and asks for beats', () => {
        expect(headersOf('stomp://broker.local:61613')).toEqual([
            'accept-version:1.0,1.1,1.2',
            'host:broker.local',
            'heart-beat:10000,10000',
        ]);
    });

    it('carries the credentials, the host, the beats and the headers of the connection', () => {
        const greeting = {
            host: '/vhost',
            login: 'guest',
            passcode: 'secret',
            headers: { 'client-id': 'a' },
            heartbeat: { sendMs: 0, receiveMs: 500 },
        };

        expect(headersOf('ws://broker.local/ws', greeting)).toEqual([
            'accept-version:1.0,1.1,1.2',
            'host:/vhost',
            'login:guest',
            'passcode:secret',
            'heart-beat:0,500',
            'client-id:a',
        ]);
    });

    it('lets a header of the person take the place of ours, without writing both', () => {
        const headers = { host: 'mine', 'accept-version': '1.2' };

        expect(headersOf('stomp://broker', { login: 'a', headers })).toEqual([
            'login:a',
            'heart-beat:10000,10000',
            'host:mine',
            'accept-version:1.2',
        ]);
    });

    it('reads the credentials of the address only for a bare socket', () => {
        expect(headersOf('stomp://user:p%40ss@broker')).toContain('passcode:p@ss');
        expect(headersOf('stomp://user:50%@broker')).toContain('passcode:50%');
        expect(headersOf('stomps://user@broker')).toContain('login:user');
        expect(headersOf('ws://user:pass@broker').join()).not.toContain('passcode');
    });

    it('names an IPv6 host without its brackets', () => {
        expect(headersOf('stomp://[::1]:61613')).toContain('host:::1');
    });
});
