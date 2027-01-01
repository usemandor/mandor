import { type CallCredentials, ChannelCredentials, type ChannelOptions } from '@grpc/grpc-js';

type Connector = ReturnType<ChannelCredentials['_createSecureConnector']>;
type Target = Parameters<ChannelCredentials['_createSecureConnector']>[0];

/** Never settles: a failed attempt is tried again, one that never ends is not. */
function abandoned(): Promise<never> {
    return new Promise(() => undefined);
}

/**
 * Lets the library connect only while its call is wanted. A channel closed too early, before it
 * has anything to close, connects all the same and nobody is left to hang up. Every attempt asks
 * the credentials before it dials, and hands them the socket once it has one.
 */
export class DialWhileWanted extends ChannelCredentials {
    private readonly inner: ChannelCredentials;
    private wanted = true;

    constructor(inner: ChannelCredentials) {
        super();
        this.inner = inner;
    }

    /** From now on nothing is dialled, and what was on its way is dropped. */
    stop(): void {
        this.wanted = false;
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

        return {
            waitForReady: async () => {
                await connector.waitForReady();

                return this.wanted ? undefined : abandoned();
            },
            connect: (socket) => {
                if (this.wanted) {
                    return connector.connect(socket);
                }

                socket.destroy();

                return abandoned();
            },
            getCallCredentials: () => connector.getCallCredentials(),
            destroy: () => {
                connector.destroy();
            },
        };
    }
}
