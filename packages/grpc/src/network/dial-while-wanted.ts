import { type Connector, WrappedCredentials } from './wrapped-credentials.js';

/** Never settles: a failed attempt is tried again, one that never ends is not. */
function abandoned(): Promise<never> {
    return new Promise(() => undefined);
}

/**
 * Lets the library connect only while its call is wanted. A channel closed too early, before it
 * has anything to close, connects all the same and nobody is left to hang up. Every attempt asks
 * the credentials before it dials, and hands them the socket once it has one.
 */
export class DialWhileWanted extends WrappedCredentials {
    private wanted = true;

    /** From now on nothing is dialled, and what was on its way is dropped. */
    stop(): void {
        this.wanted = false;
    }

    protected override wrap(connector: Connector): Connector {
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
