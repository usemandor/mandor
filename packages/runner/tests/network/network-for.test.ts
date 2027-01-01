import { DEFAULT_NETWORK_SETTINGS, type NetworkSettings } from '@mandor/schema';
import { beforeEach, describe, expect, it } from 'vitest';

import { networkFor, type NetworkDeps } from '../../src/network/network-for.js';

let settings: NetworkSettings;

beforeEach(() => {
    settings = DEFAULT_NETWORK_SETTINGS;
});

type Overrides = Partial<Omit<NetworkDeps, 'settings'>> & { secrets?: Record<string, string> };

function dial(
    overrides: Overrides = {},
): (url: string) => ReturnType<ReturnType<typeof networkFor>> {
    const { secrets = {}, ...deps } = overrides;

    return networkFor({
        settings: () => Promise.resolve(settings),
        resolveProxy: () => Promise.resolve('DIRECT'),
        env: {},
        proxyPassword: () => Promise.resolve(secrets['proxy'] ?? null),
        passphrase: (id) => Promise.resolve(secrets[`certificate:${id}`] ?? null),
        ...deps,
    });
}

function settle(written: Partial<NetworkSettings>): void {
    settings = { ...DEFAULT_NETWORK_SETTINGS, ...written };
}

function proxyOf(proxy: Partial<NetworkSettings['proxy']>): NetworkSettings['proxy'] {
    return { ...DEFAULT_NETWORK_SETTINGS.proxy, ...proxy };
}

describe('the proxy a url dials through', () => {
    /** The transport refuses it by name: an error thrown here would read as one of the request. */
    it.each(['', 'ana'])(
        'hands on a written proxy that is no URL, for user "%s"',
        async (username) => {
            settle({ proxy: proxyOf({ mode: 'custom', url: 'http://', username }) });

            await expect(dial()('https://api.test')).resolves.toEqual({
                proxy: { url: 'http://' },
                tls: {},
            });
        },
    );

    it('asks the system by default, as http for a socket', async () => {
        const asked: string[] = [];
        const resolveProxy = (url: string): Promise<string> => {
            asked.push(url);

            return Promise.resolve('PROXY corp.test:3128');
        };

        await expect(dial({ resolveProxy })('wss://api.test/live')).resolves.toEqual({
            proxy: { url: 'http://corp.test:3128' },
            tls: {},
        });
        expect(asked).toEqual(['https://api.test/live']);
    });

    it('asks for a gRPC url as the http one it travels over', async () => {
        const asked: string[] = [];
        const resolveProxy = (url: string): Promise<string> => {
            asked.push(url);

            return Promise.resolve('DIRECT');
        };

        await dial({ resolveProxy })('grpcs://api.test:443');

        expect(asked).toEqual(['https://api.test/']);
    });

    it('goes direct when the system says DIRECT', async () => {
        await expect(dial()('https://api.test')).resolves.toEqual({ tls: {} });
    });

    it('reads the environment of the process in its mode', async () => {
        settle({ proxy: proxyOf({ mode: 'environment' }) });

        const network = await dial({ env: { HTTPS_PROXY: 'env.test:8080' } })('https://api.test');

        expect(network.proxy).toEqual({ url: 'http://env.test:8080' });
    });

    it('goes direct in its mode, whatever the system says', async () => {
        settle({ proxy: proxyOf({ mode: 'none' }) });

        const resolveProxy = (): Promise<string> => Promise.resolve('PROXY corp.test:1');

        await expect(dial({ resolveProxy })('https://api.test')).resolves.toEqual({ tls: {} });
    });

    it('dials the written proxy, with the user and the password of the keychain', async () => {
        settle({
            proxy: proxyOf({ mode: 'custom', url: 'socks5://corp.test:1080', username: 'ana' }),
        });

        const network = await dial({ secrets: { proxy: 's3cr t' } })('https://api.test');

        expect(network.proxy).toEqual({ url: 'socks5://ana:s3cr%20t@corp.test:1080' });
    });

    it('dials the written proxy with the user alone when the keychain keeps no password', async () => {
        settle({
            proxy: proxyOf({ mode: 'custom', url: 'socks5://corp.test:1080', username: 'ana' }),
        });

        const network = await dial()('https://api.test');

        expect(network.proxy).toEqual({ url: 'socks5://ana@corp.test:1080' });
    });

    it('dials the written proxy without credentials when no user is named', async () => {
        settle({ proxy: proxyOf({ mode: 'custom', url: 'http://corp.test:3128' }) });

        const network = await dial({ secrets: { proxy: 'unused' } })('https://api.test');

        expect(network.proxy).toEqual({ url: 'http://corp.test:3128/' });
    });

    it('goes direct to a host the written bypass names', async () => {
        settle({
            proxy: proxyOf({ mode: 'custom', url: 'http://corp.test:1', bypass: ['*.local'] }),
        });

        await expect(dial()('https://printer.local')).resolves.toEqual({ tls: {} });
    });

    it('goes direct in custom mode while no proxy is written', async () => {
        settle({ proxy: proxyOf({ mode: 'custom' }) });

        await expect(dial()('https://api.test')).resolves.toEqual({ tls: {} });
    });
});

describe('the settings a dial reads', () => {
    /** A change in the settings applies to the next request without building the network again. */
    it('asks for them at each dial', async () => {
        const network = dial();

        settle({ proxy: proxyOf({ mode: 'none' }) });

        await expect(network('https://api.test')).resolves.toEqual({ tls: {} });

        settle({ proxy: proxyOf({ mode: 'custom', url: 'http://corp.test:3128' }) });

        await expect(network('https://api.test')).resolves.toEqual({
            proxy: { url: 'http://corp.test:3128/' },
            tls: {},
        });
    });
});
