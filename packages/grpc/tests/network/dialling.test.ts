import { Socket } from 'node:net';

import { ChannelCredentials, Client } from '@grpc/grpc-js';
import { describe, expect, it, vi } from 'vitest';

import { channelOf } from '../../src/network/channel-of.js';
import { closeForGood } from '../../src/network/close-for-good.js';
import { credentialsOf } from '../../src/network/credentials-of.js';
import { DialWhileWanted } from '../../src/network/dial-while-wanted.js';
import { DEFAULT_MAX_RECEIVE_BYTES } from '../../src/network/grpc-connection.js';
import { GrpcUrlError } from '../../src/network/grpc-url-error.js';
import { subchannelsOf } from '../../src/network/library-internals.js';
import { parseGrpcUrl } from '../../src/network/parse-grpc-url.js';
import { proxyOf } from '../../src/network/proxy-of.js';
import { WithoutIpServername } from '../../src/network/without-ip-servername.js';
import { type Connector, WrappedCredentials } from '../../src/network/wrapped-credentials.js';

describe('parseGrpcUrl', () => {
    it.each([
        ['grpc://a.test', { host: 'a.test', port: 80, secure: false, prefix: '' }],
        [
            'GRPC://Bücher.test:5',
            { host: 'xn--bcher-kva.test', port: 5, secure: false, prefix: '' },
        ],
        ['http://a.test:8080/', { host: 'a.test', port: 8080, secure: false, prefix: '' }],
        [' grpcs://[::1]/x/y/ ', { host: '[::1]', port: 443, secure: true, prefix: '/x/y' }],
        ['https://a.test/api', { host: 'a.test', port: 443, secure: true, prefix: '/api' }],
    ])('reads %s', (url, address) => {
        expect(parseGrpcUrl(url)).toEqual(address);
    });

    it.each(['a.test:80', 'ws://a.test', 'grpc://', 'not a url'])('refuses %s', (url) => {
        expect(() => parseGrpcUrl(url)).toThrow(GrpcUrlError);
    });

    it('refuses what the call could not carry, without repeating the password', () => {
        for (const url of ['grpc://u:hush@a.test', 'grpc://a.test?q=1', 'grpc://a.test#f']) {
            expect(() => parseGrpcUrl(url)).toThrow('takes no user, query or fragment');
        }
    });
});

describe('proxyOf', () => {
    it('takes the port of HTTP and no credentials when none are written', () => {
        expect(proxyOf('http://p.test')).toEqual({
            target: 'dns:p.test:80',
            address: 'p.test:80',
            credentials: undefined,
        });
        expect(proxyOf('http://u@p.test:3128')).toEqual({
            target: 'dns:p.test:3128',
            address: 'p.test:3128',
            credentials: 'u:',
        });
    });

    it.each([
        ['https://p.test', 'crosses only an http:// proxy'],
        ['nonsense', 'the proxy is not a URL'],
    ])('refuses %s', (url, why) => {
        expect(() => proxyOf(url)).toThrow(why);
    });
});

describe('channelOf', () => {
    const address = parseGrpcUrl('grpc://a.test:5');

    it('dials the server with nothing retried and nothing from the environment', () => {
        const { target, options } = channelOf(address, { url: 'x' }, undefined);

        expect(target).toBe('dns:a.test:5');
        expect(options).toMatchObject({
            'grpc.enable_retries': 0,
            'grpc.enable_http_proxy': 0,
            'grpc.max_receive_message_length': DEFAULT_MAX_RECEIVE_BYTES,
        });
        expect(Object.keys(options).join(' ')).not.toMatch(/keepalive|authority|user_agent/);
    });

    it('adds what the request asks for', () => {
        const connection = {
            url: 'x',
            authority: '[::1]:9',
            keepaliveMs: 30_000,
            maxReceiveBytes: 7,
            proxy: { url: 'http://u:p@p.test:1' },
        };

        expect(channelOf(address, connection, 'me/1')).toMatchObject({
            target: 'dns:p.test:1',
            options: {
                'grpc.default_authority': '[::1]:9',
                'grpc.ssl_target_name_override': '::1',
                'grpc.keepalive_time_ms': 30_000,
                'grpc.max_receive_message_length': 7,
                'grpc.primary_user_agent': 'me/1',
                'grpc.http_connect_target': 'dns:a.test:5',
                'grpc.http_connect_creds': 'u:p',
            },
        });
    });

    it('leaves out an empty authority, no keepalive and a proxy without credentials', () => {
        const connection = {
            url: 'x',
            authority: '',
            keepaliveMs: 0,
            proxy: { url: 'http://p.test:1' },
        };
        const { options } = channelOf(address, connection, undefined);

        expect(Object.keys(options).join(' ')).not.toMatch(/keepalive|authority|creds/);
    });
});

describe('credentialsOf', () => {
    it('is plain without TLS and secure with it, even with no settings', () => {
        expect(credentialsOf(false)._isSecure()).toBe(false);
        expect(credentialsOf(true)._isSecure()).toBe(true);
        expect(credentialsOf(true)).toBeInstanceOf(WithoutIpServername);
    });

    it('equals only itself', () => {
        const credentials = credentialsOf(true);

        expect(credentials._equals(credentials)).toBe(true);
        expect(credentials._equals(credentialsOf(true))).toBe(false);
    });
});

describe('WithoutIpServername', () => {
    const inner = ChannelCredentials.createSsl();

    function serverNameFor(path: string): unknown {
        const connector = new WithoutIpServername(inner)._createSecureConnector(
            { scheme: 'dns', path },
            {},
        );
        const settings: unknown = Reflect.get(connector, 'connectionOptions');

        return Reflect.get(settings as object, 'servername');
    }

    it('asks for a name by name and for an address by none', () => {
        expect(serverNameFor('a.test:1')).toBe('a.test');
        expect(serverNameFor('10.0.0.1:1')).toBeUndefined();
        expect(serverNameFor('[::1]:1')).toBeUndefined();
    });

    it('leaves alone a connector that has no settings of that shape', () => {
        const credentials = new WithoutIpServername(ChannelCredentials.createInsecure());
        const connector = credentials._createSecureConnector({ scheme: 'dns', path: 'a:1' }, {});

        expect(connector.getCallCredentials()).toBeDefined();
    });
});

describe('WrappedCredentials', () => {
    it('is what it wraps, with a say on each connector it makes', () => {
        const made: Connector[] = [];

        class Noted extends WrappedCredentials {
            protected override wrap(connector: Connector): Connector {
                made.push(connector);

                return connector;
            }
        }

        const credentials = new Noted(ChannelCredentials.createInsecure());
        const connector = credentials._createSecureConnector(
            { scheme: 'dns', path: 'a.test:1' },
            {},
        );

        expect(made).toEqual([connector]);
        expect(credentials._isSecure()).toBe(false);
        expect(credentials._equals(ChannelCredentials.createInsecure())).toBe(false);
    });
});

describe('DialWhileWanted', () => {
    function connectorOf(credentials: DialWhileWanted) {
        return credentials._createSecureConnector({ scheme: 'dns', path: 'a.test:1' }, {});
    }

    it('connects while its call is wanted', async () => {
        const credentials = new DialWhileWanted(ChannelCredentials.createInsecure());
        const connector = connectorOf(credentials);
        const socket = new Socket();

        await connector.waitForReady();

        await expect(connector.connect(socket)).resolves.toMatchObject({ socket });
        expect(credentials._isSecure()).toBe(false);
        expect(connector.getCallCredentials()).toBeDefined();
        connector.destroy();
    });

    /** Settling would have the library try again; a marker behind it says it did not. */
    it('lets no attempt go on once stopped, and hangs up the one on its way', async () => {
        const credentials = new DialWhileWanted(ChannelCredentials.createInsecure());
        const connector = connectorOf(credentials);
        const socket = new Socket();
        const settled = vi.fn();

        credentials.stop();
        void connector.waitForReady().finally(settled);
        void connector.connect(socket).finally(settled);
        await new Promise(setImmediate);

        expect(socket.destroyed).toBe(true);
        expect(settled).not.toHaveBeenCalled();
    });

    it('equals only itself', () => {
        const credentials = new DialWhileWanted(credentialsOf(true));

        expect(credentials._isSecure()).toBe(true);
        expect(credentials._equals(credentials)).toBe(true);
        expect(credentials._equals(new DialWhileWanted(credentialsOf(true)))).toBe(false);
    });
});

describe('closeForGood', () => {
    it('still closes a client whose connections it cannot find', () => {
        const close = vi.fn();

        closeForGood({ close, getChannel: () => null });

        expect(close).toHaveBeenCalledOnce();
    });

    /** The library hands over the address of an IP a moment later, closed or not. */
    it('leaves no connection behind in a client closed as it began to dial', async () => {
        const client = new Client('dns:127.0.0.1:1', ChannelCredentials.createInsecure(), {
            'grpc.use_local_subchannel_pool': 1,
        });
        const turn = (): Promise<unknown> => new Promise((resolve) => setImmediate(resolve));

        client.getChannel().getConnectivityState(true);
        closeForGood(client);
        await turn();
        await turn();

        expect(subchannelsOf(client)).toEqual([]);
    });

    it('closes a client that never connected', () => {
        const client = new Client('dns:a.invalid:1', ChannelCredentials.createInsecure());

        closeForGood(client);

        expect(client.getChannel().getConnectivityState(false)).toBe(4);
    });
});

describe('an address that cannot travel', () => {
    it('refuses a proxy whose password is not written as a URL writes it', () => {
        expect(() => proxyOf('http://user:%zz@127.0.0.1:1')).toThrow(GrpcUrlError);
    });

    it('keeps a password given without a user', () => {
        expect(proxyOf('http://:secret@127.0.0.1:1').credentials).toBe(':secret');
    });

    it.each(['a b', 'host\n', 'h\u00e9'])('refuses the authority %j', (authority) => {
        const address = { host: 'h', port: 1, secure: false, prefix: '' };

        expect(() => channelOf(address, { url: '', authority }, undefined)).toThrow(GrpcUrlError);
    });
});
