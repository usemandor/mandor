import { GrpcUrlError } from './grpc-url-error.js';

export type GrpcAddress = {
    /** As written in a URL: an IPv6 address keeps its brackets. */
    host: string;
    port: number;
    secure: boolean;
    /** Path every call goes under, empty or starting with `/` and without a trailing one. */
    prefix: string;
};

const SCHEMES: Readonly<Record<string, { secure: boolean; port: number }>> = {
    'http:': { secure: false, port: 80 },
    'https:': { secure: true, port: 443 },
};

/** The scheme as HTTP spells it: only under that one does a URL turn a name to what DNS takes. */
function overHttp(url: string): string {
    return url.trim().replace(/^grpc(s?):/iu, 'http$1:');
}

export function parseGrpcUrl(url: string): GrpcAddress {
    const parsed = URL.parse(overHttp(url));
    const scheme = parsed === null ? undefined : SCHEMES[parsed.protocol];

    if (parsed === null || scheme === undefined || parsed.hostname === '') {
        throw new GrpcUrlError(
            'a gRPC URL is grpc://, grpcs://, http:// or https://, then the host',
        );
    }

    if (`${parsed.username}${parsed.password}${parsed.search}${parsed.hash}` !== '') {
        throw new GrpcUrlError('a gRPC URL takes no user, query or fragment');
    }

    return {
        host: parsed.hostname,
        port: parsed.port === '' ? scheme.port : Number(parsed.port),
        secure: scheme.secure,
        prefix: parsed.pathname.replace(/\/+$/, ''),
    };
}
