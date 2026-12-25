import { DEFAULT_NETWORK_SETTINGS, type NetworkSettings } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { sendableSettings } from '../../src/network/sendable-settings.js';

const CERTIFICATE = { id: 'one', host: 'api.test', certPath: '', keyPath: '', pfxPath: 'x.p12' };

const SAVED: NetworkSettings = {
    ...DEFAULT_NETWORK_SETTINGS,
    proxy: { ...DEFAULT_NETWORK_SETTINGS.proxy, url: 'http://corp.test:1' },
    clientCertificates: [CERTIFICATE],
};

function typed(url: string, host: string): NetworkSettings {
    return {
        ...SAVED,
        proxy: { ...SAVED.proxy, mode: 'none', url },
        clientCertificates: [{ ...CERTIFICATE, host, pfxPath: 'y.p12' }],
    };
}

describe('what goes to main of the settings being typed', () => {
    it('sends the last saved value in place of one half typed, and the rest as typed', () => {
        const sent = sendableSettings(typed('corp', 'api:'), SAVED);

        expect(sent.proxy).toEqual({ ...SAVED.proxy, mode: 'none' });
        expect(sent.clientCertificates).toEqual([{ ...CERTIFICATE, pfxPath: 'y.p12' }]);
    });

    /** Left out of the list, main would take the passphrase of the certificate with it. */
    it('never leaves out a saved certificate whose host is being written again', () => {
        const sent = sendableSettings(typed('', ''), SAVED);

        expect(sent.clientCertificates.map((each) => each.host)).toEqual(['api.test']);
    });

    it('leaves out a certificate that never had a host', () => {
        const sent = sendableSettings(typed('', ''), DEFAULT_NETWORK_SETTINGS);

        expect(sent.clientCertificates).toEqual([]);
    });
});
