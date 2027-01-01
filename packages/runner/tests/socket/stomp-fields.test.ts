import { describe, expect, it } from 'vitest';

import { stompFieldsOf } from '../../src/socket/stomp-fields.js';

function resolve(text: string): string {
    return text.replaceAll('{{vhost}}', '/shop');
}

describe('what a STOMP connection greets with', () => {
    it('is nothing for a connection of another transport, whatever group it kept', () => {
        expect(
            stompFieldsOf({ transport: 'mqtt', stomp: { host: 'a' } }, undefined, resolve),
        ).toEqual({});
    });

    it('offers every version and the default beats when the file writes nothing', () => {
        expect(stompFieldsOf({ transport: 'stomp' }, undefined, resolve)).toEqual({
            stomp: { heartbeat: { sendMs: 10_000, receiveMs: 10_000 } },
        });
    });

    it('resolves the virtual host, asks one version and takes the pair of Basic', () => {
        const stomp = {
            version: '1.1' as const,
            host: '{{vhost}}',
            heartbeatOutMs: 0,
            heartbeatInMs: 5_000,
        };

        expect(
            stompFieldsOf(
                { transport: 'stomp', stomp },
                { username: 'ana', password: 's3cret' },
                resolve,
            ),
        ).toEqual({
            stomp: {
                host: '/shop',
                login: 'ana',
                passcode: 's3cret',
                headers: { 'accept-version': '1.1' },
                heartbeat: { sendMs: 0, receiveMs: 5_000 },
            },
        });
    });
});
