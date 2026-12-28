/** A dial the proxy stopped, told with its host and port and never with who it is for. */
export class ProxyDialError extends Error {
    constructor(
        readonly reason: 'proxy-url' | 'proxy-auth' | 'proxy-refused' | 'proxy-failed',
        detail: string,
        options?: ErrorOptions,
        /** What the proxy answered, when it did: its status, headers and the start of its body. */
        readonly answer?: string | undefined,
    ) {
        super(detail, options);
        this.name = 'ProxyDialError';
    }
}
