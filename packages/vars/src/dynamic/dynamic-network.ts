import { pickOne, randomBelow } from './random-below.js';

/** The three blocks of RFC 5737, kept for documentation: no machine answers there. */
const DOCUMENTATION_BLOCKS = ['192.0.2', '198.51.100', '203.0.113'];

export function dynamicIp(): string {
    return `${pickOne(DOCUMENTATION_BLOCKS)}.${String(1 + randomBelow(254))}`;
}

/** An address of `2001:db8::/32`, the IPv6 block of RFC 3849 for documentation. */
export function dynamicIpv6(): string {
    const groups = Array.from({ length: 6 }, () => (1 + randomBelow(0xffff)).toString(16));

    return `2001:db8:${groups.join(':')}`;
}
