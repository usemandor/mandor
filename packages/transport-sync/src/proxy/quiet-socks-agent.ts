const EXPERIMENTAL = 'SOCKS5 proxy support is experimental';

/**
 * Builds a SOCKS5 agent of undici without the line it writes about its own support, which says
 * nothing a person can act on. Every other warning goes out as it would.
 */
export function quietSocksAgent<T>(build: () => T): T {
    const emit = Reflect.get(process, 'emitWarning');

    Reflect.set(process, 'emitWarning', (warning: string | Error, ...rest: unknown[]) => {
        if (!String(warning).startsWith(EXPERIMENTAL)) {
            Reflect.apply(emit, process, [warning, ...rest]);
        }
    });

    try {
        return build();
    } finally {
        Reflect.set(process, 'emitWarning', emit);
    }
}
