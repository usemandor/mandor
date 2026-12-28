import type { AnyNode } from 'acorn';

import { byType, on, type NodeTable } from '../node-table.js';

import { calledPath, soleValue, type CryptoScript } from './crypto-script.js';

/** What a value of CryptoJS is, as far as writing it anew goes. */
export type Kind = 'digest' | 'utf8' | 'bytes' | 'other';

const ALGORITHMS = ['md5', 'sha1', 'sha256', 'sha384', 'sha512'] as const;

export const HASH_CALLS: ReadonlyMap<string, string> = new Map(
    ALGORITHMS.map((algorithm) => [algorithm.toUpperCase(), algorithm]),
);

export const HMAC_CALLS: ReadonlyMap<string, string> = new Map(
    ALGORITHMS.map((algorithm) => [`Hmac${algorithm.toUpperCase()}`, algorithm]),
);

/** How each encoder of CryptoJS is read off a digest of `mandor.crypto`. */
export const ENCODINGS: ReadonlyMap<string, string> = new Map([
    ['Hex', 'hex'],
    ['Base64', 'base64'],
    ['Base64url', 'base64url'],
]);

const KINDS: ReadonlyMap<string, Kind> = new Map<string, Kind>([
    ...[...HASH_CALLS.keys(), ...HMAC_CALLS.keys()].map((path): [string, Kind] => [path, 'digest']),
    ['enc.Utf8.parse', 'utf8'],
    ['enc.Base64.parse', 'bytes'],
    ['enc.Hex.parse', 'bytes'],
]);

const VALUES: NodeTable<[CryptoScript], AnyNode> = new Map([
    on('Identifier', (node, script: CryptoScript) => soleValue(script, node)),
    on('CallExpression', (node) => node),
]);

/** The kind of a value: that of the call that gives it, straight or through a name. */
export function kindOf(script: CryptoScript, node: AnyNode): Kind {
    const value = byType(VALUES, node, script);
    const path = value === undefined ? undefined : calledPath(script, value);

    return KINDS.get(path ?? '') ?? 'other';
}
