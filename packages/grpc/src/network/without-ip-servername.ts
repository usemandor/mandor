import { isIP } from 'node:net';

import { type CallCredentials, ChannelCredentials, type ChannelOptions } from '@grpc/grpc-js';

type Connector = ReturnType<ChannelCredentials['_createSecureConnector']>;
type Target = Parameters<ChannelCredentials['_createSecureConnector']>[0];

/**
 * The library asks TLS for the host as the server name even when it is an IP address, which TLS
 * does not allow: Node 24 warns and newer ones refuse to connect at all. Dropped, the certificate
 * is still checked against the address.
 */
export class WithoutIpServername extends ChannelCredentials {
    private readonly inner: ChannelCredentials;

    constructor(inner: ChannelCredentials) {
        super();
        this.inner = inner;
    }

    override _isSecure(): boolean {
        return this.inner._isSecure();
    }

    override _equals(other: ChannelCredentials): boolean {
        return other === this;
    }

    override _createSecureConnector(
        target: Target,
        options: ChannelOptions,
        callCredentials?: CallCredentials,
    ): Connector {
        const connector = this.inner._createSecureConnector(target, options, callCredentials);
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
