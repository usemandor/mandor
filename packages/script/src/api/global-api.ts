import { globalEntry, type ApiEntry, type StandardName } from './api-entry.js';
import { CLASS_MEMBERS, type StandardClass } from './standard-types.js';

/** The names of `console`, each with its signature and its parameters. */
const CONSOLE_API: readonly (readonly [string, string, readonly string[]])[] = [
    ['log', '(...values: unknown[]): void', ['values']],
    ['info', '(...values: unknown[]): void', ['values']],
    ['warn', '(...values: unknown[]): void', ['values']],
    ['error', '(...values: unknown[]): void', ['values']],
    ['debug', '(...values: unknown[]): void', ['values']],
    ['dirxml', '(...values: unknown[]): void', ['values']],
    ['dir', '(value: unknown): void', ['value']],
    ['trace', '(...values: unknown[]): void', ['values']],
    ['assert', '(condition: unknown, ...values: unknown[]): void', ['condition', 'values']],
    ['table', '(data: unknown, columns?: string[]): void', ['data', 'columns']],
    ['group', '(...label: unknown[]): void', ['label']],
    ['groupCollapsed', '(...label: unknown[]): void', ['label']],
    ['groupEnd', '(): void', []],
    ['count', '(label?: string): void', ['label']],
    ['countReset', '(label?: string): void', ['label']],
    ['time', '(label?: string): void', ['label']],
    ['timeLog', '(label?: string, ...values: unknown[]): void', ['label', 'values']],
    ['timeEnd', '(label?: string): void', ['label']],
    ['clear', '(): void', []],
];

/** A function or class of JavaScript whose name is its path. */
function named(
    name: StandardName,
    signature: string,
    parameters: readonly string[] = [],
): ApiEntry {
    return globalEntry(name, name, signature, parameters);
}

/** A class of JavaScript, with what its instances hold. */
function classed(
    name: StandardClass,
    signature: string,
    parameters: readonly string[] = [],
): ApiEntry {
    return { ...named(name, signature, parameters), members: CLASS_MEMBERS[name] };
}

const CALLBACK =
    '(callback: (...values: any[]) => void, delay?: number, ...values: unknown[]): number';
const BUFFER = 'ArrayBuffer | ArrayBufferView';
const ALGORITHM = 'string | { name: string }';

/** `crypto` of the web. */
const CRYPTO_API: readonly (readonly [string, string, readonly string[]])[] = [
    ['randomUUID', '(): string', []],
    ['getRandomValues', '<T extends ArrayBufferView>(array: T): T', ['array']],
    [
        'subtle.digest',
        `(algorithm: ${ALGORITHM}, data: ${BUFFER}): Promise<ArrayBuffer>`,
        ['algorithm', 'data'],
    ],
    [
        'subtle.importKey',
        `(format: 'raw', keyData: ${BUFFER}, algorithm: { name: 'HMAC'; hash: ${ALGORITHM} }, extractable: boolean, usages: ('sign' | 'verify')[]): Promise<MandorCryptoKey>`,
        ['format', 'keyData', 'algorithm', 'extractable', 'usages'],
    ],
    [
        'subtle.sign',
        `(algorithm: ${ALGORITHM}, key: MandorCryptoKey, data: ${BUFFER}): Promise<ArrayBuffer>`,
        ['algorithm', 'key', 'data'],
    ],
    [
        'subtle.verify',
        `(algorithm: ${ALGORITHM}, key: MandorCryptoKey, signature: ${BUFFER}, data: ${BUFFER}): Promise<boolean>`,
        ['algorithm', 'key', 'signature', 'data'],
    ],
];

/** Every name of JavaScript the guest gives. */
export const GLOBAL_API: readonly ApiEntry[] = [
    ...CONSOLE_API.map(([name, signature, parameters]) =>
        globalEntry('console', `console.${name}`, signature, parameters),
    ),
    named('atob', '(data: string): string', ['data']),
    named('btoa', '(data: string): string', ['data']),
    classed(
        'URLSearchParams',
        'new (init?: string | Record<string, unknown> | [string, unknown][]): URLSearchParams',
        ['init'],
    ),
    ...CRYPTO_API.map(([name, signature, parameters]) =>
        globalEntry('crypto', `crypto.${name}`, signature, parameters),
    ),
    classed('URL', 'new (url: string | URL, base?: string | URL): URL', ['url', 'base']),
    classed('TextEncoder', 'new (): TextEncoder'),
    classed('TextDecoder', 'new (label?: string, options?: MandorDecoderOptions): TextDecoder', [
        'label',
        'options',
    ]),
    named('setTimeout', CALLBACK, ['callback', 'delay', 'values']),
    named('clearTimeout', '(id?: number): void', ['id']),
    named('setInterval', CALLBACK, ['callback', 'delay', 'values']),
    named('clearInterval', '(id?: number): void', ['id']),
    named('queueMicrotask', '(callback: () => void): void', ['callback']),
    named('structuredClone', '<T>(value: T): T', ['value']),
];
