import type { AsyncAPIDocumentInterface } from '@asyncapi/parser';
import {
    type InteropSecurityScheme,
    type InteropServer,
    isRecord,
    readServerVariables,
} from '@mandor/interop-core';

import { securityNamesOf } from './map-security.js';
import { ADDRESS_BESIDE } from '../document/address-beside.js';
import { unknownKeys } from '../document/unknown-keys.js';

const KNOWN = [
    'url',
    'host',
    'pathname',
    'protocol',
    'protocolVersion',
    'security',
    'variables',
    'description',
    ADDRESS_BESIDE,
];

/**
 * One connection per server the document offers. The bindings of the server are deliberately
 * *not* known keys: they ride in `extras`, because what they say — query, headers, handshake —
 * is a decision for the writer of the connection, not for this mapping.
 */
export function serversOf(
    document: AsyncAPIDocumentInterface,
    raw: Record<string, unknown>,
    schemes: Record<string, InteropSecurityScheme>,
): InteropServer[] {
    return document
        .servers()
        .all()
        .map((server) => {
            const rawServer = rawNamed(raw, 'servers', server.id());
            const description = rawServer?.['description'];
            const version = rawServer?.['protocolVersion'];

            return {
                name: server.id(),
                ...(typeof description === 'string' ? { description } : {}),
                url: addressOf(server.url(), rawServer),
                protocol: server.protocol(),
                ...(typeof version === 'string' ? { protocolVersion: version } : {}),
                security: securityNamesOf(rawServer?.['security'], schemes),
                variables: readServerVariables(rawServer?.['variables']),
                extras: rawServer === undefined ? {} : unknownKeys(rawServer, KNOWN),
            };
        });
}

/**
 * The address of a server as its document says it: the whole one beside its parts when there is
 * one, or the one the parser reads. That one puts a `/` nobody wrote after a host with no path.
 */
function addressOf(read: string, raw: Record<string, unknown> = {}): string {
    const { [ADDRESS_BESIDE]: beside, host, pathname = '' } = raw;

    if (typeof beside === 'string') {
        return beside;
    }

    const endsInHost = typeof host === 'string' && !host.endsWith('/') && pathname === '';

    return endsInHost ? read.replace(/\/$/u, '') : read;
}

/** The raw form of a named thing — servers and channels keep their document spelling there. */
export function rawNamed(
    raw: Record<string, unknown>,
    kind: string,
    name: string | undefined,
): Record<string, unknown> | undefined {
    const group = raw[kind];

    if (!isRecord(group) || name === undefined) {
        return undefined;
    }

    const entry = group[name];

    return isRecord(entry) ? entry : undefined;
}
