import { GrpcUrlError } from './grpc-url-error.js';

export type ProxyRoute = {
    /** What the channel dials instead of the server. */
    target: string;
    credentials: string | undefined;
};

/** Only a plain HTTP proxy with `CONNECT`: it is what the library knows how to cross. */
export function proxyOf(url: string): ProxyRoute {
    const parsed = URL.parse(url);

    if (parsed?.protocol !== 'http:') {
        const scheme = parsed?.protocol ?? 'that';

        throw new GrpcUrlError(`gRPC crosses only an http:// proxy, not a ${scheme} one`);
    }

    const user = decodeURIComponent(parsed.username);
    const password = decodeURIComponent(parsed.password);

    return {
        target: `dns:${parsed.hostname}:${parsed.port === '' ? '80' : parsed.port}`,
        credentials: user === '' ? undefined : `${user}:${password}`,
    };
}
