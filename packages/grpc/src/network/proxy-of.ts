import { GrpcUrlError } from './grpc-url-error.js';

export type ProxyRoute = {
    /** What the channel dials instead of the server. */
    target: string;
    /** Host and port, as a failure names the proxy: never who it is for. */
    address: string;
    credentials: string | undefined;
};

/** Only a plain HTTP proxy with `CONNECT`: it is what the library knows how to cross. */
export function proxyOf(url: string): ProxyRoute {
    const parsed = URL.parse(url);

    if (parsed?.protocol !== 'http:') {
        const scheme = parsed?.protocol ?? 'that';

        throw new GrpcUrlError(`gRPC crosses only an http:// proxy, not a ${scheme} one`);
    }

    const user = decoded(parsed.username);
    const password = decoded(parsed.password);

    const address = `${parsed.hostname}:${parsed.port === '' ? '80' : parsed.port}`;

    return {
        target: `dns:${address}`,
        address,
        credentials: user === '' && password === '' ? undefined : `${user}:${password}`,
    };
}

/** A `%` that escapes nothing is kept by `URL` and refused here, without repeating it. */
function decoded(part: string): string {
    try {
        return decodeURIComponent(part);
    } catch {
        throw new GrpcUrlError(
            'the user or password of the proxy is not written as a URL writes it',
        );
    }
}
