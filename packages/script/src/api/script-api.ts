import type { ScriptRunInput } from '../contract/script-run.js';

import { mandorEntry, type ApiEntry, type MandorMember, type StandardName } from './api-entry.js';
import { GLOBAL_API } from './global-api.js';

export type ScriptEvent = ScriptRunInput['event'];

/** The names of JavaScript every script has, in the order the guest hands them over. */
export const STANDARD_NAMES: readonly StandardName[] = [
    'console',
    'atob',
    'btoa',
    'URLSearchParams',
    'crypto',
    'URL',
    'TextEncoder',
    'TextDecoder',
    'setTimeout',
    'clearTimeout',
    'setInterval',
    'clearInterval',
    'queueMicrotask',
    'structuredClone',
];

/** What of the request a script may write. What it may not, it reads. */
export type RequestField = 'url' | 'method' | 'query' | 'headers' | 'body';

export type EventApi = {
    /** What `mandor` holds in the event, in the order the guest builds it. */
    members: readonly MandorMember[];
    /** The parts of `request` that a write leaves an effect for, in this event. */
    requestWrites: readonly RequestField[];
};

const EVERY_EVENT: readonly MandorMember[] = ['variables', 'test', 'expect', 'crypto'];

/** What each event shows to a script: the one place that says so. The guest and the editor read it. */
export const API_BY_EVENT: Record<ScriptEvent, EventApi> = {
    onBeforeRequest: {
        members: [...EVERY_EVENT, 'request', 'sendRequest'],
        requestWrites: ['url', 'method', 'query', 'headers', 'body'],
    },
    onResponse: {
        members: [...EVERY_EVENT, 'request', 'response', 'sendRequest'],
        requestWrites: [],
    },
    onBeforeConnect: {
        members: [...EVERY_EVENT, 'request', 'sendRequest'],
        requestWrites: ['url', 'query', 'headers'],
    },
    onConnect: { members: [...EVERY_EVENT, 'socket', 'sendRequest'], requestWrites: [] },
    onMessage: { members: [...EVERY_EVENT, 'message', 'socket'], requestWrites: [] },
};

const TEXT_OR_NOTHING = 'string | undefined';

function readLines(owner: 'request' | 'response', part: string): ApiEntry[] {
    const at = `${owner}.${part}`;

    return [
        mandorEntry(owner, `${at}.get`, `(name: string): ${TEXT_OR_NOTHING}`, ['name']),
        mandorEntry(owner, `${at}.has`, '(name: string): boolean', ['name']),
        mandorEntry(owner, `${at}.forEach`, '(body: (value: string, name: string) => void): void', [
            'body',
        ]),
        mandorEntry(owner, `${at}.toObject`, '(): Record<string, string | string[]>'),
    ];
}

function editLines(part: string): ApiEntry[] {
    const at = `request.${part}`;

    return [
        ...readLines('request', part),
        mandorEntry('request', `${at}.set`, '(name: string, value: unknown): void', [
            'name',
            'value',
        ]),
        mandorEntry('request', `${at}.delete`, '(name: string): void', ['name']),
    ];
}

/** `expect` is called, and holds `fail`. */
const EXPECT_SIGNATURE =
    '{ (actual: unknown, message?: string): Assertion; ' +
    'fail(message?: string): never; ' +
    'fail(actual: unknown, expected: unknown, message?: string): never }';

const SEND_OPTIONS =
    'string | { url: string | { raw: string }; method?: string; headers?: Record<string, unknown> | { name: string; value: unknown }[]; header?: unknown; body?: unknown }';

/** What `sendRequest` calls with what came of it, as Postman does. */
const SEND_CALLBACK = '(error: any, response: MandorResponse) => void';

/** Every name the guest defines, each under what owns it. */
export const SCRIPT_API: readonly ApiEntry[] = [
    ...GLOBAL_API,
    mandorEntry('variables', 'variables.get', `(name: MandorVariableName): ${TEXT_OR_NOTHING}`, [
        'name',
    ]),
    mandorEntry('variables', 'variables.set', '(name: MandorVariableName, value: unknown): void', [
        'name',
        'value',
    ]),
    mandorEntry('variables', 'variables.has', '(name: MandorVariableName): boolean', ['name']),
    mandorEntry('variables', 'variables.replaceIn', '(text: string): string', ['text']),
    mandorEntry(
        'test',
        'test',
        '(name: string, body: (done: (error?: unknown) => void) => unknown): Promise<void>',
        ['name', 'body'],
    ),
    mandorEntry('expect', 'expect', EXPECT_SIGNATURE, ['actual', 'message']),
    mandorEntry(
        'crypto',
        'crypto.hash',
        '(algorithm: MandorHashAlgorithm, data: MandorBytes): MandorDigest',
        ['algorithm', 'data'],
    ),
    mandorEntry(
        'crypto',
        'crypto.hmac',
        '(algorithm: MandorHashAlgorithm, key: MandorBytes, data: MandorBytes): MandorDigest',
        ['algorithm', 'key', 'data'],
    ),
    mandorEntry('request', 'request.url', 'string'),
    mandorEntry('request', 'request.method', 'string'),
    mandorEntry('request', 'request.body', TEXT_OR_NOTHING),
    ...editLines('headers'),
    ...editLines('query'),
    mandorEntry('response', 'response.status', 'number'),
    mandorEntry('response', 'response.time', 'number'),
    mandorEntry('response', 'response.text', `(): ${TEXT_OR_NOTHING}`),
    mandorEntry('response', 'response.json', '(): any'),
    ...readLines('response', 'headers'),
    mandorEntry('response', 'response.to', 'ResponseAssertion'),
    mandorEntry('message', 'message.text', TEXT_OR_NOTHING),
    mandorEntry('message', 'message.direction', "'incoming' | 'outgoing'"),
    mandorEntry('message', 'message.binary', 'boolean'),
    mandorEntry('message', 'message.event', TEXT_OR_NOTHING),
    mandorEntry('message', 'message.eventId', TEXT_OR_NOTHING),
    mandorEntry('message', 'message.json', '(): MandorSample'),
    mandorEntry('socket', 'socket.send', '(text: string): void', ['text']),
    mandorEntry(
        'sendRequest',
        'sendRequest',
        `(options: ${SEND_OPTIONS}, callback?: ${SEND_CALLBACK}): Promise<MandorResponse>`,
        ['options', 'callback'],
    ),
];
