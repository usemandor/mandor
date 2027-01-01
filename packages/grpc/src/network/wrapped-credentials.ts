import { type CallCredentials, ChannelCredentials, type ChannelOptions } from '@grpc/grpc-js';

export type Connector = ReturnType<ChannelCredentials['_createSecureConnector']>;
type Target = Parameters<ChannelCredentials['_createSecureConnector']>[0];

/** The credentials of another, with a say on each connector they make. */
export abstract class WrappedCredentials extends ChannelCredentials {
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
        return this.wrap(this.inner._createSecureConnector(target, options, callCredentials));
    }

    protected abstract wrap(connector: Connector): Connector;
}
