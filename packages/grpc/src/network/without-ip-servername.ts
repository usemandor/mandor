import { isIP } from 'node:net';

import { type Connector, WrappedCredentials } from './wrapped-credentials.js';

/**
 * The library asks TLS for the host as the server name even when it is an IP address, which TLS
 * does not allow: Node 24 warns and newer ones refuse to connect at all. Dropped, the certificate
 * is still checked against the address.
 */
export class WithoutIpServername extends WrappedCredentials {
    protected override wrap(connector: Connector): Connector {
        const settings: unknown = Reflect.get(connector, 'connectionOptions');

        if (isIpServername(settings)) {
            Reflect.deleteProperty(settings, 'servername');
        }

        return connector;
    }
}

function isIpServername(settings: unknown): settings is { servername: string } {
    return (
        typeof settings === 'object' &&
        settings !== null &&
        'servername' in settings &&
        typeof settings.servername === 'string' &&
        isIP(settings.servername) !== 0
    );
}
