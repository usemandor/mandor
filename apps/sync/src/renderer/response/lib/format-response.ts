import { formatDuration, formatNumber } from '@mandor/i18n';

/** A phase of a send, which is often under a millisecond: up to two decimals, none trailing. */
export function formatPreciseDuration(ms: number, language: string): string {
    return ms < 1000 ? `${formatNumber(ms, language, 2, 0)} ms` : formatDuration(ms, language);
}

export function httpVersionLabel(version: '1.1' | '2'): string {
    return `HTTP/${version}`;
}

export type StatusFamily =
    'client-error' | 'informational' | 'redirect' | 'server-error' | 'success';

/** Which of the five hundreds a status belongs to; the schema keeps it between 100 and 599. */
export function statusFamilyOf(status: number): StatusFamily {
    if (status >= 500) {
        return 'server-error';
    }

    if (status >= 400) {
        return 'client-error';
    }

    if (status >= 300) {
        return 'redirect';
    }

    return status >= 200 ? 'success' : 'informational';
}

/** An end of the socket as it is written in a URL: an IPv6 address goes in brackets. */
export function formatSocketEnd(address: string, port: number): string {
    return address.includes(':') ? `[${address}]:${String(port)}` : `${address}:${String(port)}`;
}

type Sizes = { headerBytes?: number | undefined; transferredBytes: number };

/** What the answer weighed on the wire: its head, when it was counted, and its body as it came. */
export function responseBytesOf(sizes: Sizes): number {
    return (sizes.headerBytes ?? 0) + sizes.transferredBytes;
}
