import { BlockList, isIP } from 'node:net';

import { hostMatches } from './host-matches.js';

/** The variables of the process, as `process.env` has them. */
export type ProcessEnvironment = Readonly<Record<string, string | undefined>>;

const SECURE = new Set(['https:', 'wss:', 'mqtts:', 'stomps:']);

/** The lower-case spelling first, the way curl reads them; the upper-case one after. */
function variable(env: ProcessEnvironment, name: string): string | undefined {
    const value = env[name.toLowerCase()] ?? env[name.toUpperCase()];

    return value === undefined || value.trim() === '' ? undefined : value.trim();
}

/** An address range as `NO_PROXY` writes it, the address in brackets or bare. */
const RANGE = /^\[?([^\]/%]+)\]?\/(\d{1,3})$/u;

const FAMILIES = new Map<number, { bits: number; type: 'ipv4' | 'ipv6' }>([
    [4, { bits: 32, type: 'ipv4' }],
    [6, { bits: 128, type: 'ipv6' }],
]);

/**
 * Whether the address a url dials falls in a range written `address/bits`. A name is never looked
 * up to find out, and a range that does not parse holds nothing.
 */
function rangeHolds(entry: string, target: URL): boolean {
    const [, base = '', bits = ''] = RANGE.exec(entry) ?? [];
    const address = target.hostname.replace(/^\[|\]$/gu, '');
    const family = FAMILIES.get(isIP(base));

    if (family === undefined || isIP(address) !== isIP(base) || Number(bits) > family.bits) {
        return false;
    }

    const range = new BlockList();

    range.addSubnet(base, Number(bits), family.type);

    return range.check(address, family.type);
}

/**
 * `NO_PROXY` the way curl reads it: `*` is everything, a name covers itself and what is under it,
 * and a range covers its addresses.
 */
function isExcluded(env: ProcessEnvironment, target: URL): boolean {
    const entries = (variable(env, 'no_proxy') ?? '')
        .split(/[\s,]+/u)
        .filter((entry) => entry !== '');

    return entries.some((entry) => {
        if (entry === '*') {
            return true;
        }

        if (entry.includes('/')) {
            return rangeHolds(entry, target);
        }

        const bare = entry.replace(/^\*?\.?/u, '');

        return hostMatches(bare, target) || hostMatches(`.${bare}`, target);
    });
}

/**
 * The proxy the environment of the process names for a url: `HTTPS_PROXY` for a secure one,
 * `HTTP_PROXY` for the rest, `ALL_PROXY` when the first says nothing, none for what
 * `NO_PROXY` leaves out. A value written without a scheme is an HTTP proxy, as curl reads it.
 */
export function environmentProxyOf(env: ProcessEnvironment, target: URL): string | undefined {
    const named = variable(env, SECURE.has(target.protocol) ? 'https_proxy' : 'http_proxy');
    const value = named ?? variable(env, 'all_proxy');

    if (value === undefined || isExcluded(env, target)) {
        return undefined;
    }

    return value.includes('://') ? value : `http://${value}`;
}
