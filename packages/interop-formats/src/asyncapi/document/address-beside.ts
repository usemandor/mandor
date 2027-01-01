/**
 * Where a server of the document says its whole address, when its protocol, host and path do not
 * say it: an address whose scheme is in a variable nobody tells, or a Socket.IO over plain http.
 */
export const ADDRESS_BESIDE = 'x-mandor-url';

/** The scheme each protocol is read as. The document says `socket.io`, and what dials it is https. */
const READ_AS: ReadonlyMap<string, string> = new Map([
    ['secure-mqtt', 'mqtts'],
    ['socket.io', 'https'],
]);

/** The scheme an address typed without one takes when it is dialed. */
const DIALED_AS: ReadonlyMap<string, string> = new Map([
    ['secure-mqtt', 'mqtts'],
    ['socket.io', 'http'],
]);

/** An address in its parts, as it is written: any of them may hold a variable in braces. */
export type AddressParts = { scheme?: string | undefined; host: string; pathname: string };

/** The address the parts of a server do not say, or undefined when whoever reads them gets it right. */
export function addressBeside(
    { scheme, host, pathname }: AddressParts,
    protocol: string,
): string | undefined {
    const place = `${host}${pathname}`;
    const dialed = scheme ?? DIALED_AS.get(protocol) ?? protocol;

    if (place === '') {
        return undefined;
    }

    if (scheme === undefined && host.startsWith('{')) {
        return place;
    }

    return dialed.toLowerCase() === (READ_AS.get(protocol) ?? protocol)
        ? undefined
        : `${dialed}://${place}`;
}
